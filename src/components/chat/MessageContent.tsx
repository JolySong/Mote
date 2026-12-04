import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Globe } from 'lucide-react';
import type { MessageMentions, RoomMember } from '../../types';
import { formatMatrixLocalpart } from '../../api/matrix';
import { useI18n } from '../../i18n';
import { isPureEmojiMessage, renderTextWithEmojis } from '../common/UnifiedEmoji';

const LONG_TEXT_CHAR_LIMIT = 460;
const LONG_TEXT_LINE_LIMIT = 10;

interface TextSegment {
  type: 'text' | 'codeblock';
  content: string;
  language?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseCodeBlocks(raw: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: raw.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'codeblock',
      language: match[1] || undefined,
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({
      type: 'text',
      content: raw.slice(lastIndex),
    });
  }

  return segments;
}

function extractSafeUrls(raw: string): string[] {
  const urlRegex = /\bhttps?:\/\/[^\s<>()]+/gi;
  const matches = raw.match(urlRegex) || [];
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const candidate of matches) {
    const cleaned = candidate.replace(/[.,;:!?)'"]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !seen.has(parsed.href)) {
        seen.add(parsed.href);
        unique.push(parsed.href);
      }
    } catch {
      // Ignore malformed URLs
    }
    if (unique.length >= 2) break;
  }

  return unique;
}

interface MentionMatchMeta {
  regex: RegExp;
  labelToMember: Map<string, RoomMember>;
}

const EMPTY_MENTION_MATCHER: MentionMatchMeta = {
  regex: /(@(?:[a-z0-9._=\-/]+:[a-z0-9.-]+(?::\d+)?|room|所有人))/gi,
  labelToMember: new Map(),
};

const mentionMatcherCache = new WeakMap<Record<string, RoomMember>, MentionMatchMeta>();

function buildMentionMatcher(roomMembers?: Record<string, RoomMember>): MentionMatchMeta {
  if (!roomMembers) return EMPTY_MENTION_MATCHER;
  const cached = mentionMatcherCache.get(roomMembers);
  if (cached) return cached;

  const labelToMember = new Map<string, RoomMember>();
  const labels = new Set<string>(['room', '所有人']);

  for (const member of Object.values(roomMembers)) {
    if (member.displayName) {
      labels.add(member.displayName);
      labelToMember.set(member.displayName.toLowerCase(), member);
    }
    const localpart = formatMatrixLocalpart(member.userId);
    if (localpart) {
      labels.add(localpart);
      if (!labelToMember.has(localpart.toLowerCase())) {
        labelToMember.set(localpart.toLowerCase(), member);
      }
    }
    const fullNoAt = member.userId.startsWith('@') ? member.userId.slice(1) : member.userId;
    labels.add(fullNoAt);
    labelToMember.set(fullNoAt.toLowerCase(), member);
  }

  const sortedLabels = Array.from(labels)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);

  // Match full Matrix user IDs or known member displayNames/localparts/@room/@所有人
  const patternParts = ['[a-z0-9._=\\-/]+:[a-z0-9.-]+(?::\\d+)?', ...sortedLabels];
  const regex = new RegExp(`(@(?:${patternParts.join('|')}))`, 'gi');
  const matcher = { regex, labelToMember };

  mentionMatcherCache.set(roomMembers, matcher);
  return matcher;
}

function renderMentionsInPlainText(
  plainText: string,
  keyPrefix: string,
  matcher: MentionMatchMeta,
  isOwn: boolean,
  selfUserId?: string,
  mentions?: MessageMentions,
  emojiSizeClass?: string,
): React.ReactNode[] {
  if (!plainText.includes('@')) {
    return [
      <React.Fragment key={keyPrefix}>
        {renderTextWithEmojis(plainText, `${keyPrefix}-em`, emojiSizeClass)}
      </React.Fragment>,
    ];
  }

  const nodes: React.ReactNode[] = [];
  const regex = new RegExp(matcher.regex.source, matcher.regex.flags);
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = regex.exec(plainText)) !== null) {
    const start = match.index;
    const token = match[0];
    const prevChar = start > 0 ? plainText[start - 1] : '';

    // Avoid matching email addresses like alice@example.com
    if (prevChar && /[a-zA-Z0-9._%+-]/.test(prevChar)) {
      continue;
    }

    if (start > lastIndex) {
      const slice = plainText.slice(lastIndex, start);
      nodes.push(
        <React.Fragment key={`${keyPrefix}-t-${tokenIdx}`}>
          {renderTextWithEmojis(slice, `${keyPrefix}-t-${tokenIdx}`, emojiSizeClass)}
        </React.Fragment>,
      );
    }

    const rawLabel = token.slice(1).toLowerCase();
    const isRoomMention = rawLabel === 'room' || rawLabel === '所有人';
    const matchedMember = matcher.labelToMember.get(rawLabel);
    const isSelfMention =
      Boolean(selfUserId) &&
      (matchedMember?.userId === selfUserId ||
        token.toLowerCase() === selfUserId!.toLowerCase() ||
        Boolean(mentions?.userIds?.includes(selfUserId!) && matchedMember?.userId === selfUserId));

    const highlightClass =
      !isOwn && (isSelfMention || isRoomMention)
        ? 'bg-amber-500/18 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
        : 'bg-teal-600/14 text-teal-800 dark:bg-teal-400/16 dark:text-teal-200';

    nodes.push(
      <span
        key={`${keyPrefix}-m-${tokenIdx}`}
        title={matchedMember?.userId}
        className={`inline [box-decoration-break:clone] rounded-md px-1 py-0.25 mx-0.25 font-medium [overflow-wrap:anywhere] ${highlightClass}`}
      >
        {renderTextWithEmojis(token, `${keyPrefix}-m-${tokenIdx}`, emojiSizeClass)}
      </span>,
    );

    lastIndex = start + token.length;
    tokenIdx += 1;
  }

  if (lastIndex < plainText.length) {
    const tail = plainText.slice(lastIndex);
    nodes.push(
      <React.Fragment key={`${keyPrefix}-end`}>
        {renderTextWithEmojis(tail, `${keyPrefix}-end`, emojiSizeClass)}
      </React.Fragment>,
    );
  }

  return nodes.length > 0
    ? nodes
    : [
        <React.Fragment key={keyPrefix}>
          {renderTextWithEmojis(plainText, `${keyPrefix}-fb`, emojiSizeClass)}
        </React.Fragment>,
      ];
}

const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  return (
    <div className="my-2 min-w-0 max-w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-mono truncate">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? t.common.copied : t.common.copy}</span>
        </button>
      </div>
      <pre className="p-3 max-w-full overflow-x-auto text-xs font-mono leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInlineText(
  text: string,
  matcher: MentionMatchMeta,
  isOwn: boolean,
  selfUserId?: string,
  mentions?: MessageMentions,
  emojiSizeClass?: string,
): React.ReactNode[] {
  // Tokenize inline code (`code`) and safe URLs (https?://...)
  const tokenRegex = /(`[^`\n]+`|\bhttps?:\/\/[^\s<>()]+)/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[0.85em] text-slate-900 dark:text-slate-100 [overflow-wrap:anywhere]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      const cleaned = part.replace(/[.,;:!?)'"]+$/, '');
      const trailing = part.slice(cleaned.length);
      try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return (
            <React.Fragment key={idx}>
              <a
                href={parsed.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-700 dark:text-teal-300 underline decoration-teal-700/40 dark:decoration-teal-300/40 underline-offset-2 hover:decoration-current break-all"
              >
                {cleaned}
              </a>
              {trailing}
            </React.Fragment>
          );
        }
      } catch {
        // Fall through to plain text
      }
    }
    return (
      <React.Fragment key={idx}>
        {renderMentionsInPlainText(
          part,
          `p-${idx}`,
          matcher,
          isOwn,
          selfUserId,
          mentions,
          emojiSizeClass,
        )}
      </React.Fragment>
    );
  });
}

interface MessageContentProps {
  body: string;
  isOwn: boolean;
  roomMembers?: Record<string, RoomMember>;
  selfUserId?: string;
  mentions?: MessageMentions;
}

const MessageContentBase: React.FC<MessageContentProps> = ({
  body,
  isOwn,
  roomMembers,
  selfUserId,
  mentions,
}) => {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const isLongText = useMemo(() => {
    if (body.length > LONG_TEXT_CHAR_LIMIT) return true;
    return body.split('\n').length > LONG_TEXT_LINE_LIMIT;
  }, [body]);

  const displayBody = useMemo(() => {
    if (!isLongText || expanded) return body;
    const lines = body.split('\n');
    if (lines.length > LONG_TEXT_LINE_LIMIT) {
      return `${lines.slice(0, LONG_TEXT_LINE_LIMIT).join('\n').slice(0, LONG_TEXT_CHAR_LIMIT)}…`;
    }
    return `${body.slice(0, LONG_TEXT_CHAR_LIMIT)}…`;
  }, [body, isLongText, expanded]);

  const segments = useMemo(() => parseCodeBlocks(displayBody), [displayBody]);
  const previewUrls = useMemo(() => extractSafeUrls(body), [body]);
  const mentionMatcher = useMemo(() => buildMentionMatcher(roomMembers), [roomMembers]);
  const pureEmoji = useMemo(() => isPureEmojiMessage(displayBody), [displayBody]);
  const emojiSizeClass = pureEmoji ? 'h-8 w-8 mx-0.5 align-middle' : undefined;

  return (
    <div className="space-y-2 min-w-0 max-w-full">
      <div className="min-w-0 max-w-full text-[length:var(--chat-font-size,14.5px)] leading-[1.6] text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
        {segments.map((seg, index) =>
          seg.type === 'codeblock' ? (
            <CodeBlock key={index} code={seg.content} language={seg.language} />
          ) : (
            <React.Fragment key={index}>
              {renderInlineText(
                seg.content,
                mentionMatcher,
                isOwn,
                selfUserId,
                mentions,
                emojiSizeClass,
              )}
            </React.Fragment>
          ),
        )}
      </div>

      {isLongText && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.chat.showLess}</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.chat.showMore}</span>
            </>
          )}
        </button>
      )}

      {previewUrls.length > 0 && (
        <div className="pt-1 space-y-1.5">
          {previewUrls.map((href) => {
            const parsed = new URL(href);
            const pathPreview =
              parsed.pathname && parsed.pathname !== '/'
                ? `${parsed.pathname}${parsed.search}`
                : parsed.origin;
            return (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`block min-w-0 max-w-full overflow-hidden rounded-lg border px-3 py-2 transition-colors ${
                  isOwn
                    ? 'border-teal-700/15 dark:border-teal-400/15 bg-white/60 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-900/80'
                    : 'border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/50 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <Globe
                      className="h-3.5 w-3.5 text-slate-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {parsed.hostname}
                    </span>
                  </div>
                  <ExternalLink
                    className="h-3.5 w-3.5 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {pathPreview}
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const MessageContent = React.memo(MessageContentBase);
