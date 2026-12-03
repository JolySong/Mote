import React from 'react';
import { Lock } from 'lucide-react';
import type { ChatRoom } from '../../types';
import { formatRoomTimestamp, useI18n } from '../../i18n';
import { Avatar } from '../common/Avatar';

interface RoomListItemProps {
  room: ChatRoom;
  isActive: boolean;
  onSelect: (roomId: string) => void;
}

export const RoomListItem: React.FC<RoomListItemProps> = ({ room, isActive, onSelect }) => {
  const { locale, t } = useI18n();
  const displayName = room.name || room.canonicalAlias || t.common.unnamedRoom;
  const lastMsg = room.messages[room.messages.length - 1];

  let preview = t.sidebar.noMessagesYet;
  if (lastMsg) {
    if (lastMsg.type === 'redacted') {
      preview = t.chat.messageRedacted;
    } else if (lastMsg.type === 'encrypted') {
      preview = t.sidebar.encryptedPreview;
    } else if (lastMsg.msgtype === 'm.image') {
      preview = `${t.sidebar.mediaImagePreview} ${lastMsg.body || ''}`.trim();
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

  return (
    <button
      type="button"
      onClick={() => onSelect(room.roomId)}
      className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors border focus-visible:outline-2 focus-visible:outline-teal-600 ${
        isActive
          ? 'bg-white dark:bg-[#19222E] border-slate-200/90 dark:border-slate-700/80 shadow-xs'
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
                room.unreadCount > 0 || isActive
                  ? 'font-semibold text-slate-900 dark:text-slate-50'
                  : 'font-medium text-slate-800 dark:text-slate-200'
              }`}
            >
              {displayName}
            </span>
          </div>
          {room.lastActivityTs > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {formatRoomTimestamp(room.lastActivityTs, locale, t)}
            </span>
          )}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{preview}</p>
          {room.unreadCount > 0 && (
            <span
              aria-label={`${room.unreadCount} unread`}
              className={`shrink-0 font-mono tabular-nums text-[11px] font-semibold ${
                room.highlightCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {room.unreadCount > 99 ? '99+' : room.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
