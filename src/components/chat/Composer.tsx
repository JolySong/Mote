import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CornerUpLeft,
  Paperclip,
  Pencil,
  SendHorizontal,
  Smile,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatRoom,
  MessageMentionTarget,
  MessageMentions,
  PendingAttachment,
} from '../../types';
import { useChatActions, useComposerState, useSession } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';
import { useTypingNotifier } from '../../hooks/useTypingNotifier';
import { readRoomDraft, saveRoomDraft } from '../../utils/drafts';
import { Avatar } from '../common/Avatar';
import { EmojiText } from '../common/UnifiedEmoji';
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
  const { replyToMessage, editingMessage } = useComposerState();
  const { setReplyToMessage, setEditingMessage, sendText, editMessage, sendAttachments } =
    useChatActions();
  const { t } = useI18n();

  const [text, setText] = useState(() => readRoomDraft(session?.userId, room.roomId));
  const [compressImages, setCompressImages] = useState(true);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [activeMention, setActiveMention] = useState<ActiveMentionToken | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mentionListRef = useRef<HTMLDivElement | null>(null);
  const selectedMentionsRef = useRef<Map<string, MessageMentionTarget>>(new Map());
  const isComposingRef = useRef(false);
  const lastCompositionEndRef = useRef(0);
  const draftTimerRef = useRef<number | null>(null);

  const { notifyTyping, stopTyping } = useTypingNotifier(session, room.roomId);

  // Restore per-room draft & reset mention tracking when switching rooms
  useEffect(() => {
    setActiveMention(null);
    setEmojiPickerOpen(false);
    setHighlightedIndex(0);
    selectedMentionsRef.current.clear();
    if (!editingMessage) {
      setText(readRoomDraft(session?.userId, room.roomId));
    }
  }, [session?.userId, room.roomId, editingMessage]);

  // Populate textarea when entering/leaving edit mode
  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.body);
      setActiveMention(null);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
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

  // Auto-resize textarea cleanly up to 160px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  // Focus textarea when replying
  useEffect(() => {
    if (replyToMessage) {
      textareaRef.current?.focus();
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

  const isMentionMenuOpen = Boolean(!isPersonalNotes && !editingMessage && activeMention);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [activeMention?.query, mentionCandidates.length]);

  useEffect(() => {
    if (!isMentionMenuOpen) return;
    const container = mentionListRef.current;
    const item = container?.querySelector<HTMLElement>(`[data-mention-idx="${highlightedIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isMentionMenuOpen]);

  const syncMentionFromCursor = (value: string, cursorPos: number) => {
    if (isPersonalNotes || editingMessage) {
      setActiveMention(null);
      return;
    }
    setActiveMention(findActiveMention(value, cursorPos));
  };

  const insertMentionCandidate = (candidate: MentionCandidate) => {
    if (!activeMention) return;
    const before = text.slice(0, activeMention.start);
    const after = text.slice(activeMention.end);
    const needsLeadingSpace = after.length === 0 || !/^\s/.test(after);
    const inserted = `@${candidate.insertText}${needsLeadingSpace ? ' ' : ''}`;
    const nextText = `${before}${inserted}${after}`;
    const nextCursor = before.length + inserted.length;

    if (!candidate.isRoom && candidate.userId) {
      selectedMentionsRef.current.set(candidate.userId, {
        userId: candidate.userId,
        displayName: candidate.displayName,
      });
    }

    setText(nextText);
    setActiveMention(null);

    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      const el = textareaRef.current;
      setText((prev) => {
        const start = el?.selectionStart ?? prev.length;
        const end = el?.selectionEnd ?? prev.length;
        const next = `${prev.slice(0, start)}${emoji}${prev.slice(end)}`;
        const nextCursor = start + emoji.length;
        window.requestAnimationFrame(() => {
          if (!textareaRef.current) return;
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(nextCursor, nextCursor);
        });
        return next;
      });
      if (!isPersonalNotes && !editingMessage) {
        notifyTyping();
      }
    },
    [isPersonalNotes, editingMessage, notifyTyping],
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

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const native = event.nativeEvent as KeyboardEvent & { keyCode?: number };
    const isImeComposing =
      native.isComposing ||
      isComposingRef.current ||
      event.key === 'Process' ||
      event.keyCode === 229 ||
      native.keyCode === 229 ||
      performance.now() - lastCompositionEndRef.current < 80;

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
    <div className="px-2.5 sm:px-6 lg:px-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 pt-1 shrink-0">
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

        {/* Lazy-loaded Full Unicode Emoji Picker Popover */}
        {emojiPickerOpen && (
          <Suspense fallback={null}>
            <EmojiPickerPopover
              onSelect={handleInsertEmoji}
              onClose={handleCloseEmojiPicker}
            />
          </Suspense>
        )}

        <div className="rounded-2xl bg-white dark:bg-[#141B24] border border-slate-200/90 dark:border-slate-800 p-2 sm:p-3 shadow-xs">
          {/* Editing Context Strip */}
          {editingMessage && (
            <div className="mb-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/70 px-3 py-2 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
            <div className="mb-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                  <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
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
                className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
            />
          )}

          {/* Input Row */}
          <div className="flex items-end gap-1.5 sm:gap-2">
            {!editingMessage && (
              <>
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

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={t.composer.attachFiles}
                  aria-label={t.composer.attachFiles}
                  className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
                >
                  <Paperclip className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setEmojiPickerOpen((v) => !v)}
              title={t.composer.emojiTrigger}
              aria-label={t.composer.emojiTrigger}
              aria-pressed={emojiPickerOpen}
              className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                emojiPickerOpen
                  ? 'border-teal-600/45 dark:border-teal-400/45 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Smile className="h-4 w-4" aria-hidden="true" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                lastCompositionEndRef.current = performance.now();
                const target = e.currentTarget;
                syncMentionFromCursor(
                  target.value,
                  target.selectionStart ?? target.value.length,
                );
              }}
              onChange={(e) => {
                const nextVal = e.target.value;
                const cursor = e.target.selectionStart ?? nextVal.length;
                setText(nextVal);
                if (!isComposingRef.current) {
                  syncMentionFromCursor(nextVal, cursor);
                }
                if (isPersonalNotes || editingMessage) return;
                if (nextVal.trim()) {
                  notifyTyping();
                } else {
                  stopTyping();
                }
              }}
              onClick={(e) => {
                const target = e.currentTarget;
                syncMentionFromCursor(target.value, target.selectionStart ?? target.value.length);
              }}
              onKeyUp={(e) => {
                if (
                  e.key === 'ArrowLeft' ||
                  e.key === 'ArrowRight' ||
                  e.key === 'Home' ||
                  e.key === 'End'
                ) {
                  const target = e.currentTarget;
                  syncMentionFromCursor(
                    target.value,
                    target.selectionStart ?? target.value.length,
                  );
                }
              }}
              onBlur={() => {
                setActiveMention(null);
              }}
              onKeyDown={handleKeyDown}
              onPaste={editingMessage ? undefined : onPaste}
              placeholder={placeholderText}
              className="flex-1 min-w-0 resize-none bg-transparent py-2 px-1 sm:px-1.5 text-[16px] sm:text-[length:var(--chat-font-size,14.5px)] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-40"
            />

            <button
              type="button"
              disabled={!canSend}
              onClick={() => void handleSend()}
              aria-label={editingMessage ? t.composer.saveEdit : t.composer.send}
              className="h-10 w-10 sm:w-auto sm:px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {editingMessage ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {editingMessage ? t.composer.saveEdit : t.composer.send}
              </span>
            </button>
          </div>

          <div className="hidden sm:flex mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span className="truncate">{t.composer.pasteHint}</span>
            <span className="font-mono shrink-0">{t.composer.dropLimitHint}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Composer = React.memo(ComposerBase);
