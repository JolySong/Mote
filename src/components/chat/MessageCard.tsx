import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Copy,
  CornerUpLeft,
  ImagePlus,
  Loader2,
  Pencil,
  RotateCcw,
  SmilePlus,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ChatMessage, ReadReceiptEntry, RoomMember } from '../../types';
import { formatClockTime, interpolate, useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';
import { useChatActions } from '../../store/chatStore';
import { Avatar } from '../common/Avatar';
import { EmojiIcon, EmojiText } from '../common/UnifiedEmoji';
import { MessageContent } from './MessageContent';
import { MediaRenderer } from './MediaRenderer';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '🔥'];

interface MessageCardProps {
  message: ChatMessage;
  senderName: string;
  senderAvatarMxcUrl?: string;
  selfUserId: string;
  selfDisplayName?: string;
  selfAvatarMxcUrl?: string;
  roomMembers: Record<string, RoomMember>;
  rawReceipts?: ReadReceiptEntry[];
  isOwn: boolean;
  isGroupedWithPrev: boolean;
  isHighlighted?: boolean;
  repliedMessage?: ChatMessage;
  repliedSenderName?: string;
  onReply: (message: ChatMessage) => void;
  onEdit?: (message: ChatMessage) => void;
  onRedact?: (message: ChatMessage) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  onRetry: (messageId: string) => void;
  onRemoveFailed: (messageId: string) => void;
}

const MessageCardBase: React.FC<MessageCardProps> = ({
  message,
  senderName,
  senderAvatarMxcUrl,
  selfUserId,
  selfDisplayName,
  selfAvatarMxcUrl,
  roomMembers,
  rawReceipts,
  isOwn,
  isGroupedWithPrev,
  isHighlighted = false,
  repliedMessage,
  repliedSenderName,
  onReply,
  onEdit,
  onRedact,
  onToggleReaction,
  onJumpToMessage,
  onRetry,
  onRemoveFailed,
}) => {
  const { locale, t } = useI18n();
  const { saveMessageAsSticker, pushToast } = useChatActions();
  const [copied, setCopied] = useState(false);
  const [savingSticker, setSavingSticker] = useState(false);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [confirmRedactInMenu, setConfirmRedactInMenu] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    selectedText: string;
    asBottomSheet: boolean;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const sheetOpenedAtRef = useRef<number>(0);

  const isPersistedEvent = message.status === 'sent' && !message.id.startsWith('local_');
  const canContextMenu = message.status === 'sent' && message.type !== 'redacted';
  const canEdit = Boolean(
    onEdit &&
      isOwn &&
      isPersistedEvent &&
      message.type === 'message' &&
      (!message.msgtype || message.msgtype === 'm.text' || message.msgtype === 'm.notice'),
  );
  const canRedact = Boolean(onRedact && isOwn && isPersistedEvent && message.type !== 'redacted');
  const canReact = Boolean(onToggleReaction && isPersistedEvent && message.type !== 'redacted');
  const canSaveAsSticker = Boolean(
    isPersistedEvent &&
      message.type === 'message' &&
      (message.msgtype === 'm.image' || message.msgtype === 'm.sticker') &&
      (message.mxcUrl || message.encryptedFile),
  );

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  useEffect(() => {
    if (!contextMenu && !reactionPickerOpen) return;
    const closeMenus = () => {
      setContextMenu(null);
      setReactionPickerOpen(false);
      setConfirmRedactInMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenus();
    };
    const isBottomSheet = Boolean(contextMenu?.asBottomSheet);
    if (!isBottomSheet) {
      window.addEventListener('click', closeMenus);
      window.addEventListener('scroll', closeMenus, true);
    }
    window.addEventListener('resize', closeMenus);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('cw:close-message-menus', closeMenus);
    return () => {
      if (!isBottomSheet) {
        window.removeEventListener('click', closeMenus);
        window.removeEventListener('scroll', closeMenus, true);
      }
      window.removeEventListener('resize', closeMenus);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('cw:close-message-menus', closeMenus);
    };
  }, [contextMenu, reactionPickerOpen]);

  const handleCardContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canContextMenu) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('cw:close-message-menus'));
    setConfirmRedactInMenu(false);
    const selectedText = window.getSelection()?.toString().trim() || '';
    const isMobile = window.innerWidth < 640;
    if (isMobile) {
      sheetOpenedAtRef.current = performance.now();
      setContextMenu({ x: 0, y: 0, selectedText, asBottomSheet: true });
      return;
    }
    const menuWidth = 224;
    const menuHeight = 230;
    const clampedX = Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8));
    const clampedY = Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8));
    setContextMenu({ x: clampedX, y: clampedY, selectedText, asBottomSheet: false });
  };

  const handleCardTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canContextMenu || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, video, audio, input, textarea')) return;
    clearLongPressTimer();
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      touchStartRef.current = null;
      window.dispatchEvent(new CustomEvent('cw:close-message-menus'));
      setConfirmRedactInMenu(false);
      sheetOpenedAtRef.current = performance.now();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(12);
        } catch {
          // ignore vibration unsupported
        }
      }
      setContextMenu({ x: 0, y: 0, selectedText: '', asBottomSheet: true });
    }, 480);
  };

  const handleCardTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.touches.length !== 1) {
      clearLongPressTimer();
      return;
    }
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
    }
  };

  const receipts = useMemo(() => {
    if (!rawReceipts || rawReceipts.length === 0) return [];
    return rawReceipts.filter((r) => r.userId !== message.senderId);
  }, [rawReceipts, message.senderId]);

  const isMediaOrEncrypted =
    message.type === 'encrypted' ||
    message.msgtype === 'm.image' ||
    message.msgtype === 'm.sticker' ||
    message.msgtype === 'm.video' ||
    message.msgtype === 'm.audio' ||
    message.msgtype === 'm.file';

  const hasImageCaption = Boolean(
    message.msgtype === 'm.image' &&
      message.filename &&
      message.body &&
      message.body.trim() !== message.filename.trim(),
  );

  const isStandaloneImage =
    message.type !== 'redacted' &&
    message.msgtype === 'm.image' &&
    !message.replyToEventId &&
    !hasImageCaption &&
    message.status !== 'failed';

  const isStandaloneSticker =
    message.type !== 'redacted' &&
    message.msgtype === 'm.sticker' &&
    !message.replyToEventId &&
    message.status !== 'failed';

  const showInlineMeta =
    isGroupedWithPrev ||
    message.isEdited ||
    message.status === 'sending' ||
    message.status === 'uploading';

  const handleCopyText = async (overrideText?: string) => {
    const textToCopy = overrideText || message.body;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleSaveAsSticker = async () => {
    if (!canSaveAsSticker || savingSticker) return;
    setSavingSticker(true);
    try {
      await saveMessageAsSticker(message);
      pushToast('success', t.chat.savedAsStickerToast);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `${t.chat.saveAsStickerFailedToast}: ${err.message}`
          : t.chat.saveAsStickerFailedToast,
      );
    } finally {
      setSavingSticker(false);
    }
  };

  const renderReplySnippet = () => {
    if (!message.replyToEventId) return null;

    const canJump = Boolean(repliedMessage && onJumpToMessage);
    const WrapperTag = canJump ? 'button' : 'div';

    return (
      <WrapperTag
        {...(canJump
          ? {
              type: 'button' as const,
              onClick: () => onJumpToMessage?.(message.replyToEventId!),
            }
          : {})}
        className={`mb-2 w-full text-left min-w-0 max-w-full rounded-lg px-2.5 py-2 border text-xs space-y-0.5 transition-colors ${
          isOwn
            ? 'border-teal-700/15 dark:border-teal-400/15 bg-white/60 dark:bg-slate-900/50'
            : 'border-slate-200/80 dark:border-slate-700/70 bg-slate-50/90 dark:bg-slate-900/60'
        } ${canJump ? 'hover:border-teal-500/50 cursor-pointer' : ''}`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 min-w-0">
          <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <EmojiText text={repliedSenderName || t.chat.replyingTo} />
          </span>
        </div>
        <p className="text-slate-600 dark:text-slate-300 line-clamp-2 break-words [overflow-wrap:anywhere]">
          {repliedMessage ? (
            repliedMessage.type === 'redacted' ? (
              t.chat.messageRedacted
            ) : repliedMessage.type === 'encrypted' ? (
              t.sidebar.encryptedPreview
            ) : (
              <EmojiText text={repliedMessage.body || repliedMessage.filename || ''} />
            )
          ) : (
            t.chat.originalMessageUnavailable
          )}
        </p>
      </WrapperTag>
    );
  };

  const renderReactions = () => {
    const reactionMap = message.reactions;
    if (!reactionMap || message.type === 'redacted') return null;
    const reactions = Object.values(reactionMap).filter((g) => g.users.length > 0);
    if (reactions.length === 0) return null;

    return (
      <div
        className={`mt-1.5 flex flex-wrap items-center gap-1 ${
          isOwn ? 'justify-end' : 'justify-start'
        }`}
      >
        {reactions.map((group) => {
          const reactedBySelf = group.users.includes(selfUserId);
          const tooltipNames = group.users
            .slice(0, 6)
            .map((uid) =>
              uid === selfUserId
                ? t.common.you
                : roomMembers[uid]?.displayName || formatMatrixLocalpart(uid),
            )
            .join(', ');

          return (
            <button
              key={group.key}
              type="button"
              disabled={!canReact}
              onClick={() => onToggleReaction?.(message.id, group.key)}
              title={tooltipNames}
              className={`h-7 sm:h-6 px-2.5 sm:px-2 rounded-lg border text-xs inline-flex items-center gap-1 transition-colors select-none ${
                reactedBySelf
                  ? 'border-teal-600/45 dark:border-teal-400/45 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 font-semibold'
                  : 'border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#141B24] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <EmojiIcon emoji={group.key} sizeClass="h-3.5 w-3.5" className="align-middle" />
              <span className="font-mono tabular-nums text-[11px] leading-none">
                {group.users.length}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderReadReceipts = () => {
    if (receipts.length === 0) return null;
    const firstReader =
      roomMembers[receipts[0].userId]?.displayName || formatMatrixLocalpart(receipts[0].userId);
    const label =
      receipts.length === 1
        ? interpolate(t.chat.readBySingle, { name: firstReader })
        : interpolate(t.chat.readByMultiple, {
            name: firstReader,
            count: receipts.length - 1,
          });

    return (
      <div
        className={`mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 ${
          isOwn ? 'justify-end' : 'justify-start'
        }`}
      >
        <div className="flex items-center -space-x-1">
          {receipts.slice(0, 3).map((r) => {
            const m = roomMembers[r.userId];
            return (
              <Avatar
                key={r.userId}
                id={r.userId}
                label={m?.displayName || formatMatrixLocalpart(r.userId)}
                mxcUrl={m?.avatarMxcUrl}
                size="xs"
              />
            );
          })}
        </div>
        <span>{label}</span>
      </div>
    );
  };

  return (
    <article
      className={`group flex gap-2 sm:gap-3 min-w-0 max-w-full rounded-2xl transition-colors ${
        isOwn ? 'justify-end' : 'justify-start'
      } ${isGroupedWithPrev ? 'pt-1.5' : 'pt-4 sm:pt-5'} ${
        isHighlighted
          ? 'bg-teal-500/10 dark:bg-teal-400/10 px-2 -mx-2 pb-1.5 ring-1 ring-teal-500/35'
          : ''
      }`}
    >
      {/* Left Avatar Slot for Others */}
      {!isOwn && (
        <div className="w-8 shrink-0 pt-0.5">
          {!isGroupedWithPrev && (
            <Avatar
              id={message.senderId}
              label={senderName}
              mxcUrl={senderAvatarMxcUrl}
              size="sm"
            />
          )}
        </div>
      )}

      <div
        className={`min-w-0 max-w-[calc(100%-3rem)] sm:max-w-[min(42rem,85%)] flex flex-col ${
          isOwn ? 'items-end' : 'items-start'
        }`}
      >
        {/* Sender Name & Timestamp Header */}
        {!isGroupedWithPrev && (
          <div
            className={`mb-1 px-0.5 flex items-center gap-2 text-xs max-w-full ${
              isOwn ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
              {isOwn ? t.common.you : <EmojiText text={senderName} />}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
              {formatClockTime(message.timestamp, locale)}
            </span>
          </div>
        )}

        {/* Message Card + Hover Quick Actions */}
        <div
          className={`relative flex items-end gap-1.5 min-w-0 max-w-full ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div
            onContextMenu={handleCardContextMenu}
            onTouchStart={handleCardTouchStart}
            onTouchMove={handleCardTouchMove}
            onTouchEnd={clearLongPressTimer}
            onTouchCancel={clearLongPressTimer}
            className={`min-w-0 max-w-full rounded-2xl border transition-colors ${
              isStandaloneSticker
                ? 'p-0'
                : isStandaloneImage
                  ? 'p-1.5'
                  : 'px-3.5 py-2.5 sm:px-4 sm:py-3'
            } ${
              message.status === 'failed'
                ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800/80'
                : isStandaloneSticker
                  ? 'bg-transparent border-transparent'
                  : isStandaloneImage
                    ? 'bg-white/80 dark:bg-[#141B24]/90 border-slate-200/80 dark:border-slate-800/90'
                    : isOwn
                      ? 'bg-[var(--chat-own-bg)] dark:bg-[var(--chat-own-bg-dark)] border-teal-700/15 dark:border-teal-400/20'
                      : 'bg-white dark:bg-[#141B24] border-slate-200/90 dark:border-slate-800'
            } ${
              message.status === 'sending' || message.status === 'uploading'
                ? 'opacity-90'
                : ''
            }`}
          >
            {renderReplySnippet()}

            {message.type === 'redacted' ? (
              <p className="text-sm italic text-slate-400 dark:text-slate-500">
                {t.chat.messageRedacted}
              </p>
            ) : isMediaOrEncrypted ? (
              <MediaRenderer message={message} />
            ) : (
              <MessageContent
                body={message.body}
                isOwn={isOwn}
                roomMembers={roomMembers}
                selfUserId={selfUserId}
                mentions={message.mentions}
                customEmotes={message.customEmotes}
              />
            )}

            {/* Inline Status Row for grouped timestamp, edited tag, or delivery state */}
            {showInlineMeta && (
              <div
                className={`mt-1.5 flex items-center justify-end gap-2 text-[11px] ${
                  isStandaloneImage ? 'px-1.5 pb-0.5' : ''
                }`}
              >
                {message.isEdited && message.type !== 'redacted' && (
                  <span className="italic text-slate-400 dark:text-slate-500">
                    ({t.chat.editedTag})
                  </span>
                )}

                {isGroupedWithPrev && (
                  <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {formatClockTime(message.timestamp, locale)}
                  </span>
                )}

                {message.status === 'sending' && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    <span>{t.chat.statusSending}</span>
                  </span>
                )}

                {message.status === 'uploading' && (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-teal-700 dark:text-teal-300">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    <span>
                      {interpolate(t.chat.statusUploading, {
                        progress: message.uploadProgress ?? 0,
                      })}
                    </span>
                  </span>
                )}
              </div>
            )}

            {/* Delivery Error Bar + Retry */}
            {message.status === 'failed' && (
              <div className="mt-2 pt-2 border-t border-rose-200/80 dark:border-rose-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 min-w-0">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {t.chat.statusFailed}
                    {message.errorMessage ? ` · ${message.errorMessage}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRetry(message.id)}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{t.common.retry}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFailed(message.id)}
                    aria-label={t.common.remove}
                    className="p-1 rounded-md text-rose-600 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Subtle Hover Action Buttons (Desktop only; mobile uses long-press sheet) */}
          {message.status === 'sent' && message.type !== 'redacted' && (
            <div
              className={`relative hidden sm:flex items-center gap-0.5 pb-1 shrink-0 transition-opacity ${
                reactionPickerOpen
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
              }`}
            >
              {canReact && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReactionPickerOpen((v) => !v);
                  }}
                  title={t.chat.reactAction}
                  aria-label={t.chat.reactAction}
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onReply(message)}
                title={t.chat.replyAction}
                aria-label={t.chat.replyAction}
                className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onEdit?.(message)}
                  title={t.chat.editAction}
                  aria-label={t.chat.editAction}
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {canSaveAsSticker && (
                <button
                  type="button"
                  disabled={savingSticker}
                  onClick={() => void handleSaveAsSticker()}
                  title={t.chat.saveAsStickerAction}
                  aria-label={t.chat.saveAsStickerAction}
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-teal-700 hover:bg-slate-200/70 dark:hover:text-teal-300 dark:hover:bg-slate-800 flex items-center justify-center transition-colors disabled:opacity-50"
                >
                  {savingSticker ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}

              {message.body && message.type === 'message' && !isStandaloneSticker && (
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  title={copied ? t.common.copied : t.common.copy}
                  aria-label={t.common.copy}
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  {copied ? (
                    <Check
                      className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}

              {/* Inline quick reaction bar popover */}
              {reactionPickerOpen && canReact && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute bottom-full mb-1.5 z-30 flex items-center gap-0.5 rounded-xl bg-white dark:bg-[#161E29] border border-slate-200 dark:border-slate-700 shadow-lg p-1 ${
                    isOwn ? 'right-0' : 'left-0'
                  }`}
                >
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setReactionPickerOpen(false);
                        onToggleReaction?.(message.id, emoji);
                      }}
                      className="h-7 w-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-transform hover:scale-110"
                    >
                      <EmojiIcon emoji={emoji} sizeClass="h-4.5 w-4.5" className="align-middle" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {renderReactions()}
        {renderReadReceipts()}
      </div>

      {/* Right Avatar Slot for Self */}
      {isOwn && (
        <div className="w-8 shrink-0 pt-0.5">
          {!isGroupedWithPrev && (
            <Avatar
              id={message.senderId}
              label={selfDisplayName || senderName}
              mxcUrl={selfAvatarMxcUrl || senderAvatarMxcUrl}
              size="sm"
            />
          )}
        </div>
      )}

      {contextMenu &&
        createPortal(
          contextMenu.asBottomSheet ? (
            <div
              className="fixed inset-0 z-[100] bg-slate-950/45 backdrop-blur-[2px] flex items-end"
              onClick={() => {
                if (performance.now() - sheetOpenedAtRef.current < 320) return;
                setContextMenu(null);
                setConfirmRedactInMenu(false);
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="w-full rounded-t-[26px] bg-white dark:bg-[#141B24] border-t border-slate-200/85 dark:border-slate-700/80 shadow-[0_-16px_44px_-8px_rgba(15,23,42,0.28)] dark:shadow-[0_-16px_44px_-8px_rgba(0,0,0,0.7)] px-3 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-1 animate-apple-modal"
              >
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300/80 dark:bg-slate-700" />

                {canReact && (
                  <div className="flex items-center justify-between gap-1 px-1 py-1.5 mb-1 border-b border-slate-200/70 dark:border-slate-800">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          setContextMenu(null);
                          onToggleReaction?.(message.id, emoji);
                        }}
                        className="h-11 flex-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 flex items-center justify-center transition-transform"
                      >
                        <EmojiIcon emoji={emoji} sizeClass="h-6 w-6" className="align-middle" />
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onReply(message);
                  }}
                  className="w-full px-3.5 py-3 rounded-xl text-left text-sm font-medium text-slate-800 dark:text-slate-100 active:bg-teal-600/12 dark:active:bg-teal-400/15 flex items-center gap-3 transition-colors"
                >
                  <CornerUpLeft className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>{t.chat.quoteReplyAction}</span>
                </button>

                {canSaveAsSticker && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={savingSticker}
                    onClick={() => {
                      setContextMenu(null);
                      void handleSaveAsSticker();
                    }}
                    className="w-full px-3.5 py-3 rounded-xl text-left text-sm font-medium text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800/80 flex items-center gap-3 transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>{t.chat.saveAsStickerAction}</span>
                  </button>
                )}

                {(contextMenu.selectedText || (message.body && message.type === 'message' && !isStandaloneSticker)) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const textToCopy = contextMenu.selectedText || message.body;
                      setContextMenu(null);
                      void handleCopyText(textToCopy);
                    }}
                    className="w-full px-3.5 py-3 rounded-xl text-left text-sm font-medium text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800/80 flex items-center gap-3 transition-colors"
                  >
                    <Copy className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    <span>{t.common.copy}</span>
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenu(null);
                      onEdit?.(message);
                    }}
                    className="w-full px-3.5 py-3 rounded-xl text-left text-sm font-medium text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800/80 flex items-center gap-3 transition-colors"
                  >
                    <Pencil className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    <span>{t.chat.editAction}</span>
                  </button>
                )}

                {canRedact && (
                  <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    {!confirmRedactInMenu ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setConfirmRedactInMenu(true)}
                        className="w-full px-3.5 py-3 rounded-xl text-left text-sm font-medium text-rose-600 dark:text-rose-400 active:bg-rose-50 dark:active:bg-rose-950/40 flex items-center gap-3 transition-colors"
                      >
                        <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{t.chat.redactAction}</span>
                      </button>
                    ) : (
                      <div className="p-2.5 space-y-2.5">
                        <p className="text-xs leading-snug text-rose-700 dark:text-rose-300">
                          {t.chat.redactConfirm}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setContextMenu(null);
                              setConfirmRedactInMenu(false);
                              onRedact?.(message);
                            }}
                            className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                          >
                            {t.common.confirm}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRedactInMenu(false)}
                            className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              role="menu"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
              className="fixed z-[100] min-w-[210px] rounded-2xl bg-white/95 dark:bg-[#161E29]/95 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/80 shadow-[0_12px_36px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_36px_-8px_rgba(0,0,0,0.6)] p-1.5 space-y-0.5"
            >
              {canReact && (
                <div className="flex items-center justify-between gap-0.5 px-1 py-1 mb-1 border-b border-slate-200/70 dark:border-slate-800">
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        onToggleReaction?.(message.id, emoji);
                      }}
                      className="h-7 w-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-transform hover:scale-110"
                    >
                      <EmojiIcon emoji={emoji} sizeClass="h-4.5 w-4.5" className="align-middle" />
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onReply(message);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-teal-600/12 dark:hover:bg-teal-400/15 hover:text-teal-800 dark:hover:text-teal-200 flex items-center gap-2.5 transition-colors whitespace-nowrap"
              >
                <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.chat.quoteReplyAction}</span>
              </button>

              {canSaveAsSticker && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={savingSticker}
                  onClick={() => {
                    setContextMenu(null);
                    void handleSaveAsSticker();
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-teal-600/12 dark:hover:bg-teal-400/15 hover:text-teal-800 dark:hover:text-teal-200 flex items-center gap-2.5 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.chat.saveAsStickerAction}</span>
                </button>
              )}

              {(contextMenu.selectedText || (message.body && message.type === 'message' && !isStandaloneSticker)) && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const textToCopy = contextMenu.selectedText || message.body;
                    setContextMenu(null);
                    void handleCopyText(textToCopy);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.common.copy}</span>
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onEdit?.(message);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.chat.editAction}</span>
                </button>
              )}

              {canRedact && (
                <div className="pt-0.5 border-t border-slate-200/70 dark:border-slate-800">
                  {!confirmRedactInMenu ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmRedactInMenu(true)}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors whitespace-nowrap"
                    >
                      <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.chat.redactAction}</span>
                    </button>
                  ) : (
                    <div className="p-2 space-y-1.5">
                      <p className="text-[11px] leading-snug text-rose-700 dark:text-rose-300">
                        {t.chat.redactConfirm}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setContextMenu(null);
                            setConfirmRedactInMenu(false);
                            onRedact?.(message);
                          }}
                          className="flex-1 h-7 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                        >
                          {t.common.confirm}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRedactInMenu(false)}
                          className="flex-1 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px]"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ),
          document.body,
        )}
    </article>
  );
};

export const MessageCard = React.memo(MessageCardBase);
