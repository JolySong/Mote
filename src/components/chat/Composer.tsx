import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CirclePlus,
  CornerUpLeft,
  Keyboard,
  Paperclip,
  Pencil,
  SendHorizontal,
  Smile,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatRoom,
  CustomEmoteItem,
  MatrixMediaInfo,
  MessageMentionTarget,
  MessageMentions,
  PendingAttachment,
} from '../../types';
import {
  useChatActions,
  useComposerState,
  useCustomEmotes,
  useSession,
} from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';
import { useTypingNotifier } from '../../hooks/useTypingNotifier';
import { readRoomDraft, saveRoomDraft } from '../../utils/drafts';
import { Avatar } from '../common/Avatar';
import { MxcEmoteImage } from '../common/MxcEmoteImage';
import { EmojiText } from '../common/UnifiedEmoji';
import { AppleEmojiInput, type AppleEmojiInputHandle } from './AppleEmojiInput';
import { AttachmentTray } from './AttachmentTray';

const EmojiPickerPopover = lazy(() =>
  import('./EmojiPickerPopover').then((m) => ({ default: m.EmojiPickerPopover })),
);

interface ComposerProps {
  room: ChatRoom;
  isPersonalNotes?: boolean;
  attachments: PendingAttachment[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onClearAttachments: () => void;
  onPaste: (event: React.ClipboardEvent) => void;
}

interface ActiveMentionToken {
  start: number;
  end: number;
  query: string;
}

interface MentionCandidate {
  key: string;
  isRoom?: boolean;
  userId?: string;
  displayName: string;
  subtitle: string;
  avatarMxcUrl?: string;
  insertText: string;
}

function findActiveMention(text: string, cursorPos: number): ActiveMentionToken | null {
  if (cursorPos <= 0 || cursorPos > text.length) return null;
  const before = text.slice(0, cursorPos);
  const atIndex = before.lastIndexOf('@');
  if (atIndex === -1) return null;

  if (atIndex > 0 && !/[\s(\[（【]/.test(before[atIndex - 1])) {
    return null;
  }

  const query = before.slice(atIndex + 1);
  if (/[\s\n\r]/.test(query)) {
    return null;
  }

  return {
    start: atIndex,
    end: cursorPos,
    query,
  };
}

function findActiveEmoteToken(text: string, cursorPos: number): ActiveMentionToken | null {
  if (cursorPos <= 1 || cursorPos > text.length) return null;
  const before = text.slice(0, cursorPos);
  const colonIndex = before.lastIndexOf(':');
  if (colonIndex === -1) return null;

  if (colonIndex > 0 && !/[\s(\[（【]/.test(before[colonIndex - 1])) {
    return null;
  }

  const query = before.slice(colonIndex + 1);
  if (!query || /[\s\n\r:]/.test(query)) {
    return null;
  }

  return {
    start: colonIndex,
    end: cursorPos,
    query,
  };
}

const ComposerBase: React.FC<ComposerProps> = ({
  room,
  isPersonalNotes = false,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onClearAttachments,
  onPaste,
}) => {
  const session = useSession();
  const customEmotes = useCustomEmotes();
  const { replyToMessage, editingMessage } = useComposerState();
  const {
    setReplyToMessage,
    setEditingMessage,
    sendText,
    sendSticker,
    editMessage,
    sendAttachments,
  } = useChatActions();
  const { t } = useI18n();

  const [text, setText] = useState(() => readRoomDraft(session?.userId, room.roomId));
  const [compressImages, setCompressImages] = useState(true);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [activeMention, setActiveMention] = useState<ActiveMentionToken | null>(null);
  const [activeEmote, setActiveEmote] = useState<ActiveMentionToken | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [emoteHighlightedIndex, setEmoteHighlightedIndex] = useState(0);

  const inputRef = useRef<AppleEmojiInputHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mentionListRef = useRef<HTMLDivElement | null>(null);
  const emoteListRef = useRef<HTMLDivElement | null>(null);
  const selectedMentionsRef = useRef<Map<string, MessageMentionTarget>>(new Map());
  const draftTimerRef = useRef<number | null>(null);

  const { notifyTyping, stopTyping } = useTypingNotifier(session, room.roomId);

  // Restore per-room draft & reset mention/emote tracking when switching rooms
  useEffect(() => {
    setActiveMention(null);
    setActiveEmote(null);
    setEmojiPickerOpen(false);
    setHighlightedIndex(0);
    setEmoteHighlightedIndex(0);
    selectedMentionsRef.current.clear();
    if (!editingMessage) {
      setText(readRoomDraft(session?.userId, room.roomId));
    }
  }, [session?.userId, room.roomId, editingMessage]);

  // Populate editor when entering/leaving edit mode
  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.body);
      setActiveMention(null);
      setActiveEmote(null);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus(editingMessage.body.length);
      });
    } else {
      setText(readRoomDraft(session?.userId, room.roomId));
    }
  }, [editingMessage, session?.userId, room.roomId]);

  // Persist non-editing draft with lightweight debounce
  useEffect(() => {
    if (editingMessage) return;
    if (draftTimerRef.current) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(() => {
      saveRoomDraft(session?.userId, room.roomId, text);
    }, 180);
    return () => {
      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
      }
    };
  }, [session?.userId, room.roomId, text, editingMessage]);

  // Focus editor when replying
  useEffect(() => {
    if (replyToMessage) {
      inputRef.current?.focus();
    }
  }, [replyToMessage]);

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (isPersonalNotes || !activeMention) return [];
    const q = activeMention.query.trim().toLowerCase();

    const memberItems: MentionCandidate[] = Object.values(room.members)
      .filter((m) => m.membership === 'join' && m.userId !== session?.userId)
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .filter((m) => {
        if (!q) return true;
        const localpart = formatMatrixLocalpart(m.userId).toLowerCase();
        return (
          m.displayName.toLowerCase().includes(q) ||
          localpart.includes(q) ||
          m.userId.toLowerCase().includes(q)
        );
      })
      .slice(0, 12)
      .map((m) => ({
        key: m.userId,
        userId: m.userId,
        displayName: m.displayName,
        subtitle: m.userId,
        avatarMxcUrl: m.avatarMxcUrl,
        insertText: m.displayName,
      }));

    const roomMatches =
      !q ||
      'room'.includes(q) ||
      'all'.includes(q) ||
      '所有人'.includes(q) ||
      '全体'.includes(q) ||
      t.composer.mentionRoomLabel.toLowerCase().includes(q);

    const results: MentionCandidate[] = [];
    if (roomMatches) {
      results.push({
        key: '__room__',
        isRoom: true,
        displayName: `@${t.composer.mentionRoomLabel}`,
        subtitle: t.composer.mentionRoomDesc,
        insertText: t.composer.mentionRoomLabel,
      });
    }
    results.push(...memberItems);
    return results;
  }, [
    isPersonalNotes,
    activeMention,
    room.members,
    session?.userId,
    t.composer.mentionRoomLabel,
    t.composer.mentionRoomDesc,
  ]);

  const emoteCandidates = useMemo<CustomEmoteItem[]>(() => {
    if (!activeEmote || editingMessage) return [];
    const q = activeEmote.query.trim().toLowerCase();
    if (!q) return [];
    return customEmotes
      .filter((item) => {
        if (!item.usage.includes('emoticon')) return false;
        return (
          item.shortcode.toLowerCase().includes(q) ||
          (item.body && item.body.toLowerCase().includes(q))
        );
      })
      .slice(0, 10);
  }, [activeEmote, editingMessage, customEmotes]);

  const isMentionMenuOpen = Boolean(!isPersonalNotes && !editingMessage && activeMention);
  const isEmoteMenuOpen = Boolean(!isMentionMenuOpen && !editingMessage && activeEmote && emoteCandidates.length > 0);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [activeMention?.query, mentionCandidates.length]);

  useEffect(() => {
    setEmoteHighlightedIndex(0);
  }, [activeEmote?.query, emoteCandidates.length]);

  useEffect(() => {
    if (!isMentionMenuOpen) return;
    const container = mentionListRef.current;
    const item = container?.querySelector<HTMLElement>(`[data-mention-idx="${highlightedIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isMentionMenuOpen]);

  useEffect(() => {
    if (!isEmoteMenuOpen) return;
    const container = emoteListRef.current;
    const item = container?.querySelector<HTMLElement>(`[data-emote-idx="${emoteHighlightedIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [emoteHighlightedIndex, isEmoteMenuOpen]);

  const syncMentionFromCursor = (value: string, cursorPos: number) => {
    if (editingMessage) {
      setActiveMention(null);
      setActiveEmote(null);
      return;
    }
    const nextMention = isPersonalNotes ? null : findActiveMention(value, cursorPos);
    setActiveMention(nextMention);
    setActiveEmote(nextMention ? null : findActiveEmoteToken(value, cursorPos));
  };

  const insertMentionCandidate = (candidate: MentionCandidate) => {
    if (!activeMention) return;
    const after = text.slice(activeMention.end);
    const needsLeadingSpace = after.length === 0 || !/^\s/.test(after);
    const inserted = `@${candidate.insertText}${needsLeadingSpace ? ' ' : ''}`;

    if (!candidate.isRoom && candidate.userId) {
      selectedMentionsRef.current.set(candidate.userId, {
        userId: candidate.userId,
        displayName: candidate.displayName,
      });
    }

    setActiveMention(null);
    inputRef.current?.replaceRange(activeMention.start, activeMention.end, inserted, true);
  };

  const insertEmoteCandidate = (candidate: CustomEmoteItem) => {
    if (!activeEmote) return;
    const after = text.slice(activeEmote.end);
    const needsTrailingSpace = after.length === 0 || !/^\s/.test(after);
    const inserted = `:${candidate.shortcode}:${needsTrailingSpace ? ' ' : ''}`;

    setActiveEmote(null);
    inputRef.current?.replaceRange(activeEmote.start, activeEmote.end, inserted, true);
  };

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      const shouldRefocus = window.matchMedia('(pointer: fine)').matches;
      inputRef.current?.insertAtCursor(emoji, shouldRefocus);
      if (!isPersonalNotes && !editingMessage) {
        notifyTyping();
      }
    },
    [isPersonalNotes, editingMessage, notifyTyping],
  );

  const handleInsertInlineEmote = useCallback(
    (shortcode: string) => {
      handleInsertEmoji(`:${shortcode}: `);
    },
    [handleInsertEmoji],
  );

  const handleSendSticker = useCallback(
    async (sticker: { url?: string; file?: File; body: string; info?: MatrixMediaInfo }) => {
      if (editingMessage) return;
      const replyId = replyToMessage?.id;
      if (window.matchMedia('(pointer: fine)').matches) {
        setEmojiPickerOpen(false);
      }
      stopTyping();
      await sendSticker(room.roomId, {
        ...sticker,
        replyToEventId: replyId,
      });
    },
    [editingMessage, replyToMessage?.id, stopTyping, sendSticker, room.roomId],
  );

  const handleCloseEmojiPicker = useCallback(() => {
    setEmojiPickerOpen(false);
  }, []);

  const resolveDraftMentions = (draftText: string): MessageMentions | undefined => {
    if (isPersonalNotes || !draftText.includes('@')) return undefined;

    const matchedTargets = new Map<string, MessageMentionTarget>();

    for (const [userId, target] of selectedMentionsRef.current.entries()) {
      if (draftText.includes(`@${target.displayName}`)) {
        matchedTargets.set(userId, target);
      }
    }

    const lowerDraft = draftText.toLowerCase();
    for (const member of Object.values(room.members)) {
      if (member.membership !== 'join' || member.userId === session?.userId) continue;
      if (matchedTargets.has(member.userId)) continue;
      const localpart = formatMatrixLocalpart(member.userId);
      if (
        lowerDraft.includes(`@${member.displayName.toLowerCase()}`) ||
        lowerDraft.includes(`@${localpart.toLowerCase()}`) ||
        lowerDraft.includes(member.userId.toLowerCase())
      ) {
        matchedTargets.set(member.userId, {
          userId: member.userId,
          displayName: member.displayName,
        });
      }
    }

    const mentionsRoom = /(?:^|[\s(\[（【])@(?:room|所有人)(?=$|[\s.,!?;:)\]}，。！？、）】])/i.test(
      draftText,
    );

    const userIds = Array.from(matchedTargets.keys());
    const targets = Array.from(matchedTargets.values());

    if (userIds.length === 0 && !mentionsRoom) {
      return undefined;
    }

    return {
      ...(userIds.length > 0 ? { userIds, targets } : {}),
      ...(mentionsRoom ? { room: true } : {}),
    };
  };

  const canSend = editingMessage
    ? text.trim().length > 0 && text.trim() !== editingMessage.body.trim()
    : text.trim().length > 0 || attachments.length > 0;

  const handleSend = async () => {
    if (!canSend) return;

    if (editingMessage) {
      const targetId = editingMessage.id;
      const updatedBody = text.trim();
      setEditingMessage(null);
      setText(readRoomDraft(session?.userId, room.roomId));
      await editMessage(room.roomId, targetId, updatedBody);
      return;
    }

    const currentText = text;
    const currentAttachments = [...attachments];
    const replyId = replyToMessage?.id;
    const mentions = resolveDraftMentions(currentText);

    setText('');
    saveRoomDraft(session?.userId, room.roomId, '');
    setActiveMention(null);
    selectedMentionsRef.current.clear();
    onClearAttachments();
    stopTyping();

    if (currentAttachments.length > 0) {
      await sendAttachments(room.roomId, currentAttachments, currentText, replyId, mentions, {
        compressImages,
      });
    } else {
      await sendText(room.roomId, currentText, replyId, mentions);
    }
  };

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    isImeComposing: boolean,
  ) => {
    if (isImeComposing) {
      return;
    }

    if (isMentionMenuOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (mentionCandidates.length > 0) {
          setHighlightedIndex((prev) => (prev + 1) % mentionCandidates.length);
        }
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (mentionCandidates.length > 0) {
          setHighlightedIndex(
            (prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length,
          );
        }
        return;
      }
      if (
        (event.key === 'Enter' || event.key === 'Tab') &&
        !event.shiftKey &&
        mentionCandidates.length > 0
      ) {
        event.preventDefault();
        const chosen = mentionCandidates[highlightedIndex] || mentionCandidates[0];
        if (chosen) {
          insertMentionCandidate(chosen);
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveMention(null);
        return;
      }
    }

    if (isEmoteMenuOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setEmoteHighlightedIndex((prev) => (prev + 1) % emoteCandidates.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setEmoteHighlightedIndex(
          (prev) => (prev - 1 + emoteCandidates.length) % emoteCandidates.length,
        );
        return;
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey) {
        event.preventDefault();
        const chosen = emoteCandidates[emoteHighlightedIndex] || emoteCandidates[0];
        if (chosen) {
          insertEmoteCandidate(chosen);
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveEmote(null);
        return;
      }
    }

    if (event.key === 'Escape' && editingMessage) {
      event.preventDefault();
      setEditingMessage(null);
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const replySenderName = replyToMessage
    ? room.members[replyToMessage.senderId]?.displayName ||
      formatMatrixLocalpart(replyToMessage.senderId)
    : '';

  const placeholderText = editingMessage
    ? t.composer.editingBanner
    : attachments.length > 0
      ? t.composer.captionPlaceholder
      : isPersonalNotes
        ? t.assistant.composerPlaceholder
        : room.encryption.isEncrypted
          ? t.composer.placeholderEncrypted
          : t.composer.placeholder;

  return (
    <div
      className={`shrink-0 bg-[#F7F7F7] dark:bg-[#111720] border-t border-slate-200/85 dark:border-slate-800/90 px-2.5 pt-2 ${
        emojiPickerOpen ? 'pb-0' : 'pb-[max(0.5rem,env(safe-area-inset-bottom))]'
      } sm:bg-transparent sm:dark:bg-transparent sm:border-t-0 sm:px-6 lg:px-8 sm:pb-4 sm:pt-1`}
    >
      <div className="relative max-w-4xl mx-auto">
        {/* @ Mention Autocomplete Popover */}
        {isMentionMenuOpen && (
          <div
            role="listbox"
            aria-label={t.composer.mentionTrigger}
            className="absolute left-0 right-0 bottom-full mb-2 z-30 rounded-2xl bg-white/95 dark:bg-[#141B24]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-xl overflow-hidden"
          >
            <div ref={mentionListRef} className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
              {mentionCandidates.length > 0 ? (
                mentionCandidates.map((item, idx) => {
                  const active = idx === highlightedIndex;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-mention-idx={idx}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        insertMentionCandidate(item);
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`w-full px-2.5 py-2.5 sm:py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors ${
                        active
                          ? 'bg-teal-600/12 dark:bg-teal-400/15 text-slate-900 dark:text-slate-50'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      {item.isRoom ? (
                        <div className="h-7 w-7 rounded-lg bg-teal-600/15 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        </div>
                      ) : (
                        <Avatar
                          id={item.userId || item.key}
                          label={item.displayName}
                          mxcUrl={item.avatarMxcUrl}
                          size="xs"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{item.displayName}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.composer.mentionEmpty}
                </div>
              )}
            </div>
            <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] text-slate-400 dark:text-slate-500">
              {t.composer.mentionHint}
            </div>
          </div>
        )}

        {/* :shortcode: Custom Inline Emote Autocomplete Popover */}
        {isEmoteMenuOpen && (
          <div
            role="listbox"
            aria-label={t.composer.emoteAutocompleteTrigger}
            className="absolute left-0 right-0 bottom-full mb-2 z-30 rounded-2xl bg-white/95 dark:bg-[#141B24]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-xl overflow-hidden"
          >
            <div ref={emoteListRef} className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
              {emoteCandidates.map((item, idx) => {
                const active = idx === emoteHighlightedIndex;
                return (
                  <button
                    key={item.shortcode}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-emote-idx={idx}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      insertEmoteCandidate(item);
                    }}
                    onMouseEnter={() => setEmoteHighlightedIndex(idx)}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors ${
                      active
                        ? 'bg-teal-600/12 dark:bg-teal-400/15 text-slate-900 dark:text-slate-50'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-900/80 flex items-center justify-center p-0.5 shrink-0">
                      <MxcEmoteImage
                        mxcUrl={item.url}
                        alt={`:${item.shortcode}:`}
                        className="max-h-full max-w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold truncate">
                        :{item.shortcode}:
                      </span>
                      {item.body && item.body !== item.shortcode && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.body}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] text-slate-400 dark:text-slate-500">
              {t.composer.emoteAutocompleteHint}
            </div>
          </div>
        )}

        <div className="sm:rounded-2xl sm:bg-white sm:dark:bg-[#141B24] sm:border sm:border-slate-200/90 sm:dark:border-slate-800 sm:p-3 sm:shadow-xs">
          {/* Editing Context Strip */}
          {editingMessage && (
            <div className="mb-2 sm:mb-2.5 rounded-lg sm:rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-amber-800 dark:text-amber-300">
                  <Pencil className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.composer.editingBanner}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  <EmojiText text={editingMessage.body} />
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMessage(null)}
                aria-label={t.common.cancel}
                className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Reply Context Strip */}
          {!editingMessage && replyToMessage && (
            <div className="mb-2 sm:mb-2.5 rounded-lg sm:rounded-xl bg-slate-200/70 dark:bg-slate-800/80 sm:bg-slate-50 sm:dark:bg-slate-900/70 sm:border sm:border-slate-200/80 sm:dark:border-slate-700/80 px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-teal-700 dark:text-teal-300">
                  <CornerUpLeft className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {t.chat.replyingTo} {replySenderName}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  <EmojiText
                    text={replyToMessage.body || replyToMessage.filename || t.sidebar.encryptedPreview}
                  />
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyToMessage(null)}
                aria-label={t.common.cancel}
                className="h-7 w-7 rounded-full sm:rounded-md text-slate-500 sm:text-slate-400 hover:text-slate-700 hover:bg-slate-300/60 sm:hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0"
              >
                <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Pre-send Media Staging Tray */}
          {!editingMessage && (
            <AttachmentTray
              attachments={attachments}
              compressImages={compressImages}
              onToggleCompressImages={() => setCompressImages((v) => !v)}
              onRemove={onRemoveAttachment}
              onAddMore={() => fileInputRef.current?.click()}
            />
          )}

          {/* Hidden File Input (Shared by Mobile & Desktop) */}
          {!editingMessage && (
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          )}

          {/* Input Row — WeChat Dock on Mobile, Card Row on Desktop */}
          <div className="flex items-end gap-2">
            {/* Desktop Left Attach + Emoji Buttons */}
            {!editingMessage && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={t.composer.attachFiles}
                aria-label={t.composer.attachFiles}
                className="hidden sm:flex h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center transition-colors shrink-0"
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setEmojiPickerOpen((v) => !v)}
              title={t.composer.emojiTrigger}
              aria-label={t.composer.emojiTrigger}
              aria-pressed={emojiPickerOpen}
              className={`hidden sm:flex h-10 w-10 rounded-xl border items-center justify-center transition-colors shrink-0 ${
                emojiPickerOpen
                  ? 'border-teal-600/45 dark:border-teal-400/45 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Smile className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Editor Wrapper (White Rounded Box on Mobile like WeChat, Seamless on Desktop) */}
            <div className="flex-1 min-w-0 rounded-[10px] bg-white dark:bg-[#1A222E] px-3 py-[7px] shadow-[0_0.5px_1.5px_rgba(15,23,42,0.06)] dark:shadow-none sm:rounded-none sm:bg-transparent sm:dark:bg-transparent sm:p-0 sm:shadow-none flex items-center">
              <AppleEmojiInput
                ref={inputRef}
                value={text}
                ariaLabel={placeholderText}
                onFocus={() => {
                  if (emojiPickerOpen && window.innerWidth < 640) {
                    setEmojiPickerOpen(false);
                  }
                }}
                onChange={(nextVal, cursor) => {
                  setText(nextVal);
                  syncMentionFromCursor(nextVal, cursor);
                  if (isPersonalNotes || editingMessage) return;
                  if (nextVal.trim()) {
                    notifyTyping();
                  } else {
                    stopTyping();
                  }
                }}
                onCursorChange={(curVal, cursor) => {
                  syncMentionFromCursor(curVal, cursor);
                }}
                onBlur={() => {
                  setActiveMention(null);
                  setActiveEmote(null);
                }}
                onKeyDown={handleKeyDown}
                onPasteFiles={editingMessage ? undefined : onPaste}
              />
            </div>

            {/* Mobile WeChat-Style Right Actions: Emoji/Keyboard + Contextual Plus/Send */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="flex sm:hidden items-center gap-1.5 shrink-0 pb-[1px]"
            >
              <button
                type="button"
                onClick={() => {
                  if (emojiPickerOpen) {
                    setEmojiPickerOpen(false);
                    inputRef.current?.focus();
                  } else {
                    inputRef.current?.blur();
                    setEmojiPickerOpen(true);
                  }
                }}
                title={t.composer.emojiTrigger}
                aria-label={t.composer.emojiTrigger}
                aria-pressed={emojiPickerOpen}
                className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${
                  emojiPickerOpen
                    ? 'text-teal-700 dark:text-teal-300 bg-teal-600/10 dark:bg-teal-400/15'
                    : 'text-slate-700 dark:text-slate-200 active:bg-slate-200/80 dark:active:bg-slate-800'
                }`}
              >
                {emojiPickerOpen ? (
                  <Keyboard className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
                ) : (
                  <Smile className="h-[23px] w-[23px] stroke-[1.75]" aria-hidden="true" />
                )}
              </button>

              {canSend || editingMessage ? (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={() => void handleSend()}
                  className="h-9 px-3.5 rounded-[8px] bg-teal-600 active:bg-teal-700 dark:bg-teal-600 dark:active:bg-teal-500 text-white text-[13.5px] font-medium disabled:opacity-40 inline-flex items-center justify-center whitespace-nowrap transition-colors"
                >
                  <span>{editingMessage ? t.composer.saveEdit : t.composer.send}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={t.composer.attachFiles}
                  aria-label={t.composer.attachFiles}
                  className="h-9 w-9 rounded-full text-slate-700 dark:text-slate-200 active:bg-slate-200/80 dark:active:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  <CirclePlus className="h-[24px] w-[24px] stroke-[1.75]" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Desktop Send Button */}
            <button
              type="button"
              disabled={!canSend}
              onClick={() => void handleSend()}
              aria-label={editingMessage ? t.composer.saveEdit : t.composer.send}
              className="hidden sm:inline-flex h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {editingMessage ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{editingMessage ? t.composer.saveEdit : t.composer.send}</span>
            </button>
          </div>

          <div className="hidden sm:flex mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span className="truncate">{t.composer.pasteHint}</span>
            <span className="font-mono shrink-0">{t.composer.dropLimitHint}</span>
          </div>
        </div>

        {/* Lazy-loaded 3-Tab Emoji & Sticker Picker (Bottom Dock Tray on Mobile, Floating Popover on Desktop) */}
        {emojiPickerOpen && (
          <Suspense fallback={null}>
            <EmojiPickerPopover
              onSelect={handleInsertEmoji}
              onSelectInlineEmote={handleInsertInlineEmote}
              onSendSticker={handleSendSticker}
              onClose={handleCloseEmojiPicker}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
};

export const Composer = React.memo(ComposerBase);
