import React from 'react';
import { Lock } from 'lucide-react';
import type { ChatRoom } from '../../types';
import { formatRoomTimestamp, useI18n } from '../../i18n';
import { Avatar } from '../common/Avatar';
import { EmojiText } from '../common/UnifiedEmoji';

interface RoomListItemProps {
  room: ChatRoom;
  isActive: boolean;
  draftText?: string;
  onSelect: (roomId: string) => void;
}

const RoomListItemBase: React.FC<RoomListItemProps> = ({
  room,
  isActive,
  draftText,
  onSelect,
}) => {
  const { locale, t } = useI18n();
  const displayName = room.name || room.canonicalAlias || t.common.unnamedRoom;
  const lastMsg = room.messages[room.messages.length - 1];
  const hasDraft = Boolean(!isActive && draftText && draftText.trim().length > 0);

  let preview = t.sidebar.noMessagesYet;
  if (lastMsg) {
    if (lastMsg.type === 'redacted') {
      preview = t.chat.messageRedacted;
    } else if (lastMsg.type === 'encrypted') {
      preview = t.sidebar.encryptedPreview;
    } else if (lastMsg.msgtype === 'm.image') {
      preview = `${t.sidebar.mediaImagePreview} ${lastMsg.body || ''}`.trim();
    } else if (lastMsg.msgtype === 'm.sticker') {
      preview = `${t.sidebar.mediaStickerPreview} ${lastMsg.body || ''}`.trim();
    } else if (lastMsg.msgtype === 'm.video') {
      preview = `${t.sidebar.mediaVideoPreview} ${lastMsg.body || ''}`.trim();
    } else if (lastMsg.msgtype === 'm.audio') {
      preview = `${t.sidebar.mediaAudioPreview} ${lastMsg.body || ''}`.trim();
    } else if (lastMsg.msgtype === 'm.file') {
      preview = `${t.sidebar.mediaFilePreview} ${lastMsg.filename || lastMsg.body || ''}`.trim();
    } else {
      preview = lastMsg.body;
    }
  }

  const hasUnread = room.unreadCount > 0;
  const unreadLabel = room.unreadCount > 99 ? '99+' : String(room.unreadCount);

  return (
    <button
      type="button"
      onClick={() => onSelect(room.roomId)}
      className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors border focus-visible:outline-2 focus-visible:outline-teal-600 ${
        isActive
          ? 'bg-white dark:bg-[#19222E] border-slate-200/90 dark:border-slate-700/80 shadow-xs'
          : hasUnread
            ? 'bg-white/60 dark:bg-[#141B24]/75 border-slate-200/60 dark:border-slate-800/80 hover:bg-white dark:hover:bg-[#19222E]'
            : 'bg-transparent border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
      }`}
    >
      <Avatar id={room.roomId} label={displayName} mxcUrl={room.avatarMxcUrl} size="md" />

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-1.5">
            {room.encryption.isEncrypted && (
              <Lock
                className="h-3.5 w-3.5 text-teal-600/80 dark:text-teal-400/80 shrink-0"
                aria-label={t.chat.encryptedRoom}
              />
            )}
            <span
              className={`truncate text-sm ${
                hasUnread || isActive
                  ? 'font-semibold text-slate-950 dark:text-white'
                  : 'font-medium text-slate-800 dark:text-slate-200'
              }`}
            >
              <EmojiText text={displayName} />
            </span>
          </div>
          {room.lastActivityTs > 0 && (
            <span
              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                hasUnread && !isActive
                  ? 'text-red-500 dark:text-red-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {formatRoomTimestamp(room.lastActivityTs, locale, t)}
            </span>
          )}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p
            className={`truncate text-xs ${
              hasUnread && !isActive
                ? 'text-slate-700 dark:text-slate-200 font-medium'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {hasDraft ? (
              <>
                <span className="font-semibold text-rose-600 dark:text-rose-400 mr-1">
                  {t.sidebar.draftPrefix}
                </span>
                <EmojiText text={draftText!.trim()} />
              </>
            ) : (
              <EmojiText text={preview} />
            )}
          </p>
          {hasUnread && (
            <span
              aria-label={`${room.unreadCount} unread`}
              className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white font-mono tabular-nums text-[11px] font-bold inline-flex items-center justify-center leading-none shadow-[0_1px_4px_rgba(239,68,68,0.45)]"
            >
              {unreadLabel}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};

export const RoomListItem = React.memo(RoomListItemBase);
