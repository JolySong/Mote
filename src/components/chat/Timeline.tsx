import React, { useMemo } from 'react';
import { ArrowDown, Loader2, MessageSquare, NotebookPen } from 'lucide-react';
import type { ChatMessage, ChatRoom } from '../../types';
import { formatMatrixLocalpart } from '../../api/matrix';
import { formatDateDivider, useI18n } from '../../i18n';
import { useAutoscroll } from '../../hooks/useAutoscroll';
import { useSession } from '../../store/chatStore';
import { MessageCard } from './MessageCard';

interface TimelineProps {
  room: ChatRoom;
  selfUserId: string;
  isPersonalNotes?: boolean;
  onReply: (msg: ChatMessage) => void;
  onRetry: (messageId: string) => void;
  onRemoveFailed: (messageId: string) => void;
  onLoadEarlier: () => void;
}

function getDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

const TimelineBase: React.FC<TimelineProps> = ({
  room,
  selfUserId,
  isPersonalNotes = false,
  onReply,
  onRetry,
  onRemoveFailed,
  onLoadEarlier,
}) => {
  const session = useSession();
  const { locale, t } = useI18n();
  const { containerRef, isNearBottom, handleScroll, scrollToBottom } = useAutoscroll(
    room.roomId,
    room.messages.length,
  );

  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of room.messages) {
      map.set(m.id, m);
    }
    return map;
  }, [room.messages]);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 py-5"
      >
        <div className="max-w-4xl mx-auto min-w-0">
          {/* Load Earlier History Trigger */}
          {room.messages.length > 0 && (
            <div className="mb-6 flex justify-center">
              {room.hasMoreHistory && room.prevBatch ? (
                <button
                  type="button"
                  disabled={room.isLoadingHistory}
                  onClick={onLoadEarlier}
                  className="px-4 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#141B24] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {room.isLoadingHistory && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {room.isLoadingHistory ? t.chat.loadingEarlier : t.chat.loadEarlier}
                  </span>
                </button>
              ) : (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  {t.chat.beginningOfHistory}
                </span>
              )}
            </div>
          )}

          {/* Empty State */}
          {room.messages.length === 0 ? (
            <div className="py-20 text-center max-w-sm mx-auto space-y-2.5">
              <div
                className={`mx-auto h-11 w-11 rounded-xl flex items-center justify-center ${
                  isPersonalNotes
                    ? 'bg-teal-600/12 dark:bg-teal-400/12 text-teal-700 dark:text-teal-300 border border-teal-600/20 dark:border-teal-400/20'
                    : 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                }`}
              >
                {isPersonalNotes ? (
                  <NotebookPen className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {isPersonalNotes ? t.assistant.emptyTitle : t.chat.emptyTimelineTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isPersonalNotes ? t.assistant.emptyDesc : t.chat.emptyTimelineDesc}
              </p>
            </div>
          ) : (
            room.messages.map((msg, idx) => {
              const prev = idx > 0 ? room.messages[idx - 1] : null;
              const currentDay = getDayKey(msg.timestamp);
              const prevDay = prev ? getDayKey(prev.timestamp) : null;
              const showDateDivider = currentDay !== prevDay;

              const isGroupedWithPrev =
                !showDateDivider &&
                Boolean(prev) &&
                prev!.senderId === msg.senderId &&
                msg.timestamp - prev!.timestamp < 5 * 60 * 1000;

              const senderMember = room.members[msg.senderId];
              const senderName =
                senderMember?.displayName || formatMatrixLocalpart(msg.senderId);
              const repliedMessage = msg.replyToEventId
                ? messageById.get(msg.replyToEventId)
                : undefined;
              const repliedSenderName = repliedMessage
                ? room.members[repliedMessage.senderId]?.displayName ||
                  formatMatrixLocalpart(repliedMessage.senderId)
                : undefined;

              return (
                <React.Fragment key={msg.txnId || msg.id}>
                  {showDateDivider && (
                    <div className="my-6 flex items-center gap-4">
                      <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateDivider(msg.timestamp, locale, t)}
                      </span>
                      <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                    </div>
                  )}

                  <MessageCard
                    message={msg}
                    senderName={senderName}
                    senderAvatarMxcUrl={senderMember?.avatarMxcUrl}
                    selfUserId={selfUserId}
                    selfDisplayName={session?.displayName}
                    selfAvatarMxcUrl={session?.avatarMxcUrl}
                    roomMembers={room.members}
                    rawReceipts={room.readReceipts[msg.id]}
                    isOwn={msg.senderId === selfUserId}
                    isGroupedWithPrev={isGroupedWithPrev}
                    repliedMessage={repliedMessage}
                    repliedSenderName={repliedSenderName}
                    onReply={onReply}
                    onRetry={onRetry}
                    onRemoveFailed={onRemoveFailed}
                  />
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>

      {/* Floating Scroll-to-Latest Button */}
      {!isNearBottom && room.messages.length > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-4 right-5 h-9 px-3.5 rounded-xl bg-white dark:bg-[#19222E] border border-slate-200 dark:border-slate-700 shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.chat.scrollToLatest}</span>
        </button>
      )}
    </div>
  );
};

export const Timeline = React.memo(TimelineBase);
