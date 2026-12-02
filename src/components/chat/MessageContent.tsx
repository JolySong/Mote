import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Globe } from 'lucide-react';
import { useI18n } from '../../i18n';

const LONG_TEXT_CHAR_LIMIT = 460;
const LONG_TEXT_LINE_LIMIT = 10;

interface TextSegment {
  type: 'text' | 'codeblock';
  content: string;
  language?: string;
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
    <div className="my-2 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
        >
          {copied ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? t.common.copied : t.common.copy}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInlineText(text: string): React.ReactNode[] {
  // Tokenize inline code (`code`) and safe URLs (https?://...)
  const tokenRegex = /(`[^`\n]+`|\bhttps?:\/\/[^\s<>()]+)/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[0.85em] text-slate-900 dark:text-slate-100"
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
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface MessageContentProps {
  body: string;
  isOwn: boolean;
}

export const MessageContent: React.FC<MessageContentProps> = ({ body, isOwn }) => {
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

  return (
    <div className="space-y-2">
      <div className="text-[14.5px] leading-[1.6] text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
        {segments.map((seg, index) =>
          seg.type === 'codeblock' ? (
            <CodeBlock key={index} code={seg.content} language={seg.language} />
          ) : (
            <React.Fragment key={index}>{renderInlineText(seg.content)}</React.Fragment>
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
                className={`block rounded-lg border px-3 py-2 transition-colors ${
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
