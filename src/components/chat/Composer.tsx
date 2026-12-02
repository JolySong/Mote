import React, { useEffect, useRef, useState } from 'react';
import { CornerUpLeft, Paperclip, SendHorizontal, X } from 'lucide-react';
import type { ChatMessage, ChatRoom, PendingAttachment } from '../../types';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';
import { useTypingNotifier } from '../../hooks/useTypingNotifier';
import { AttachmentTray } from './AttachmentTray';

interface ComposerProps {
  room: ChatRoom;
  attachments: PendingAttachment[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onClearAttachments: () => void;
  onPaste: (event: React.ClipboardEvent) => void;
}

export const Composer: React.FC<ComposerProps> = ({
  room,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onClearAttachments,
  onPaste,
}) => {
  const { session, replyToMessage, setReplyToMessage, sendText, sendAttachments } = useChat();
  const { t } = useI18n();
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { notifyTyping, stopTyping } = useTypingNotifier(session, room.roomId);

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

  const canSend = text.trim().length > 0 || attachments.length > 0;

  const handleSend = async () => {
    if (!canSend) return;
    const currentText = text;
    const currentAttachments = [...attachments];
    const replyId = replyToMessage?.id;

    setText('');
    onClearAttachments();
    stopTyping();

    if (currentAttachments.length > 0) {
      await sendAttachments(room.roomId, currentAttachments, currentText, replyId);
    } else {
      await sendText(room.roomId, currentText, replyId);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  const replySenderName = replyToMessage
    ? room.members[replyToMessage.senderId]?.displayName ||
      formatMatrixLocalpart(replyToMessage.senderId)
    : '';

  const placeholderText =
    attachments.length > 0
      ? t.composer.captionPlaceholder
      : room.encryption.isEncrypted
        ? t.composer.placeholderEncrypted
        : t.composer.placeholder;

  return (
    <div className="px-4 sm:px-6 lg:px-8 pb-4 pt-1 shrink-0">
      <div className="max-w-4xl mx-auto rounded-2xl bg-white dark:bg-[#141B24] border border-slate-200/90 dark:border-slate-800 p-3 shadow-xs">
        {/* Reply Context Strip */}
        {replyToMessage && (
          <div className="mb-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {t.chat.replyingTo} {replySenderName}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {replyToMessage.body || replyToMessage.filename || t.sidebar.encryptedPreview}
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
        <AttachmentTray attachments={attachments} onRemove={onRemoveAttachment} />

        {/* Input Row */}
        <div className="flex items-end gap-2">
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

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) {
                notifyTyping();
              } else {
                stopTyping();
              }
            }}
            onKeyDown={handleKeyDown}
            onPaste={onPaste}
            placeholder={placeholderText}
            className="flex-1 resize-none bg-transparent py-2 px-1.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-40"
          />

          <button
            type="button"
            disabled={!canSend}
            onClick={() => void handleSend()}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <SendHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t.composer.send}</span>
          </button>
        </div>

        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
          <span className="truncate">{t.composer.pasteHint}</span>
          <span className="hidden sm:inline font-mono shrink-0">{t.composer.dropLimitHint}</span>
        </div>
      </div>
    </div>
  );
};
