import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Copy,
  CornerUpLeft,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, ReadReceiptEntry, RoomMember } from '../../types';
import { formatClockTime, interpolate, useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';
import { Avatar } from '../common/Avatar';
import { MessageContent } from './MessageContent';
import { MediaRenderer } from './MediaRenderer';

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
  repliedMessage?: ChatMessage;
  repliedSenderName?: string;
  onReply: (message: ChatMessage) => void;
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
  repliedMessage,
  repliedSenderName,
  onReply,
  onRetry,
  onRemoveFailed,
}) => {
  const { locale, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    selectedText: string;
  } | null>(null);

  const canContextMenu = message.status === 'sent' && message.type !== 'redacted';

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('cw:close-message-menus', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('cw:close-message-menus', closeMenu);
    };
  }, [contextMenu]);

  const handleCardContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canContextMenu) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('cw:close-message-menus'));
    const selectedText = window.getSelection()?.toString().trim() || '';
    const menuWidth = 168;
    const menuHeight = message.body && message.type === 'message' ? 92 : 50;
    const clampedX = Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8));
    const clampedY = Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8));
    setContextMenu({ x: clampedX, y: clampedY, selectedText });
  };

  const receipts = useMemo(() => {
    if (!rawReceipts || rawReceipts.length === 0) return [];
    return rawReceipts.filter((r) => r.userId !== message.senderId);
  }, [rawReceipts, message.senderId]);

  const isMediaOrEncrypted =
    message.type === 'encrypted' ||
    message.msgtype === 'm.image' ||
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

  const showInlineMeta =
    isGroupedWithPrev || message.status === 'sending' || message.status === 'uploading';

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

  const renderReplySnippet = () => {
    if (!message.replyToEventId) return null;

    return (
      <div
        className={`mb-2 min-w-0 max-w-full rounded-lg px-2.5 py-2 border text-xs space-y-0.5 ${
          isOwn
            ? 'border-teal-700/15 dark:border-teal-400/15 bg-white/60 dark:bg-slate-900/50'
            : 'border-slate-200/80 dark:border-slate-700/70 bg-slate-50/90 dark:bg-slate-900/60'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 min-w-0">
          <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{repliedSenderName || t.chat.replyingTo}</span>
        </div>
        <p className="text-slate-600 dark:text-slate-300 line-clamp-2 break-words [overflow-wrap:anywhere]">
          {repliedMessage
            ? repliedMessage.type === 'encrypted'
              ? t.sidebar.encryptedPreview
              : repliedMessage.body || repliedMessage.filename
            : t.chat.originalMessageUnavailable}
        </p>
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
      className={`group flex gap-3 min-w-0 max-w-full [content-visibility:auto] [contain-intrinsic-size:auto_76px] ${
        isOwn ? 'justify-end' : 'justify-start'
      } ${isGroupedWithPrev ? 'mt-1.5' : 'mt-5'}`}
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
        className={`min-w-0 max-w-[min(42rem,85%)] flex flex-col ${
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
              {isOwn ? t.common.you : senderName}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
              {formatClockTime(message.timestamp, locale)}
            </span>
          </div>
        )}

        {/* Message Card + Hover Quick Actions */}
        <div
          className={`flex items-end gap-1.5 min-w-0 max-w-full ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div
            onContextMenu={handleCardContextMenu}
            className={`min-w-0 max-w-full rounded-2xl border transition-colors ${
              isStandaloneImage ? 'p-1.5' : 'px-4 py-3'
            } ${
              message.status === 'failed'
                ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800/80'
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
              />
            )}

            {/* Inline Status Row for grouped timestamp or delivery state */}
            {showInlineMeta && (
              <div
                className={`mt-1.5 flex items-center justify-end gap-2 text-[11px] ${
                  isStandaloneImage ? 'px-1.5 pb-0.5' : ''
                }`}
              >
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

          {/* Subtle Hover Action Buttons */}
          {message.status === 'sent' && message.type !== 'redacted' && (
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 pb-1 shrink-0">
              <button
                type="button"
                onClick={() => onReply(message)}
                title={t.chat.replyAction}
                aria-label={t.chat.replyAction}
                className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {message.body && message.type === 'message' && (
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  title={copied ? t.common.copied : t.common.copy}
                  aria-label={t.common.copy}
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          )}
        </div>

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
          <div
            role="menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-[100] min-w-[160px] rounded-2xl bg-white/95 dark:bg-[#161E29]/95 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/80 shadow-[0_12px_36px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_36px_-8px_rgba(0,0,0,0.6)] p-1.5"
          >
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

            {(contextMenu.selectedText || (message.body && message.type === 'message')) && (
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
          </div>,
          document.body,
        )}
    </article>
  );
};

export const MessageCard = React.memo(MessageCardBase);
