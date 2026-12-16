import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, Loader2, MessageSquare, NotebookPen } from 'lucide-react';
import type { ChatMessage, ChatRoom } from '../../types';
import { formatMatrixLocalpart } from '../../api/matrix';
import { formatDateDivider, useI18n } from '../../i18n';
import { useSession } from '../../store/chatStore';
import { MessageCard } from './MessageCard';

interface TimelineProps {
  room: ChatRoom;
  selfUserId: string;
  isPersonalNotes?: boolean;
  highlightMessageId?: string | null;
  onReply: (msg: ChatMessage) => void;
  onEdit: (msg: ChatMessage) => void;
  onRedact: (msg: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onRetry: (messageId: string) => void;
  onRemoveFailed: (messageId: string) => void;
  onLoadEarlier: () => void;
}

type TimelineRow =
  | { kind: 'history-header'; key: string }
  | { kind: 'date'; key: string; timestamp: number }
  | {
      kind: 'message';
      key: string;
      message: ChatMessage;
      isGroupedWithPrev: boolean;
      senderName: string;
      senderAvatarMxcUrl?: string;
      repliedMessage?: ChatMessage;
      repliedSenderName?: string;
    };

function getDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

const TimelineBase: React.FC<TimelineProps> = ({
  room,
  selfUserId,
  isPersonalNotes = false,
  highlightMessageId = null,
  onReply,
  onEdit,
  onRedact,
  onToggleReaction,
  onRetry,
  onRemoveFailed,
  onLoadEarlier,
}) => {
  const session = useSession();
  const { locale, t } = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const isNearBottomRef = useRef(true);
  const [jumpHighlightId, setJumpHighlightId] = useState<string | null>(null);
  const jumpHighlightTimerRef = useRef<number | null>(null);

  const prevRoomIdRef = useRef<string | null>(null);
  const prevFirstMsgIdRef = useRef<string | null>(null);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(0);

  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of room.messages) {
      map.set(m.id, m);
    }
    return map;
  }, [room.messages]);

  const rows = useMemo<TimelineRow[]>(() => {
    if (room.messages.length === 0) return [];
    const list: TimelineRow[] = [{ kind: 'history-header', key: '__history_header__' }];

    for (let idx = 0; idx < room.messages.length; idx++) {
      const msg = room.messages[idx];
      const prev = idx > 0 ? room.messages[idx - 1] : null;
      const currentDay = getDayKey(msg.timestamp);
      const prevDay = prev ? getDayKey(prev.timestamp) : null;
      const showDateDivider = currentDay !== prevDay;

      if (showDateDivider) {
        list.push({
          kind: 'date',
          key: `date_${currentDay}_${msg.timestamp}`,
          timestamp: msg.timestamp,
        });
      }

      const isGroupedWithPrev =
        !showDateDivider &&
        Boolean(prev) &&
        prev!.senderId === msg.senderId &&
        msg.timestamp - prev!.timestamp < 5 * 60 * 1000;

      const senderMember = room.members[msg.senderId];
      const senderName = senderMember?.displayName || formatMatrixLocalpart(msg.senderId);
      const repliedMessage = msg.replyToEventId ? messageById.get(msg.replyToEventId) : undefined;
      const repliedSenderName = repliedMessage
        ? room.members[repliedMessage.senderId]?.displayName ||
          formatMatrixLocalpart(repliedMessage.senderId)
        : undefined;

      list.push({
        kind: 'message',
        key: msg.txnId || msg.id,
        message: msg,
        isGroupedWithPrev,
        senderName,
        senderAvatarMxcUrl: senderMember?.avatarMxcUrl,
        repliedMessage,
        repliedSenderName,
      });
    }

    return list;
  }, [room.messages, room.members, messageById]);

  const rowIndexByMessageId = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.kind === 'message') {
        map.set(row.message.id, i);
      }
    }
    return map;
  }, [rows]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollContainerRef.current,
    getItemKey: (index) => rows[index]?.key ?? index,
    estimateSize: (index) => {
      const row = rows[index];
      if (!row) return 84;
      if (row.kind === 'history-header') return 48;
      if (row.kind === 'date') return 56;
      if (row.message.msgtype === 'm.image' || row.message.msgtype === 'm.video') return 260;
      if (row.message.msgtype === 'm.sticker') return 196;
      return row.isGroupedWithPrev ? 68 : 96;
    },
    overscan: 10,
  });

  const scrollToBottom = useCallback(
    (smooth = false) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      if (rows.length > 0) {
        virtualizer.scrollToIndex(rows.length - 1, {
          align: 'end',
          behavior: smooth ? 'smooth' : 'auto',
        });
      }
      window.requestAnimationFrame(() => {
        if (!scrollContainerRef.current) return;
        scrollContainerRef.current.scrollTo({
          top: scrollContainerRef.current.scrollHeight,
          behavior: smooth ? 'smooth' : 'auto',
        });
        isNearBottomRef.current = true;
        setIsNearBottom(true);
      });
    },
    [rows.length, virtualizer],
  );

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 140;
    isNearBottomRef.current = near;
    setIsNearBottom(near);
  }, []);

  // Coordinate room switch auto-scroll, prepend scroll-anchor preservation, and append auto-scroll
  useLayoutEffect(() => {
    const msgs = room.messages;
    const firstId = msgs.length > 0 ? msgs[0].id : null;
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
    const lastId = lastMsg ? lastMsg.id : null;

    const prevRoomId = prevRoomIdRef.current;
    const prevFirstId = prevFirstMsgIdRef.current;
    const prevLastId = prevLastMsgIdRef.current;
    const prevCount = prevMsgCountRef.current;

    prevRoomIdRef.current = room.roomId;
    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
    prevMsgCountRef.current = msgs.length;

    if (rows.length === 0) return;

    // 1. Switched to a different room or initial load -> jump directly to bottom
    if (prevRoomId !== room.roomId || prevCount === 0) {
      isNearBottomRef.current = true;
      setIsNearBottom(true);
      virtualizer.scrollToIndex(rows.length - 1, { align: 'end' });
      window.requestAnimationFrame(() => {
        const el = scrollContainerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
      return;
    }

    // 2. Older messages were prepended (first message changed, last message unchanged, count grew)
    if (
      prevFirstId &&
      firstId !== prevFirstId &&
      lastId === prevLastId &&
      msgs.length > prevCount
    ) {
      const anchorRowIdx = rowIndexByMessageId.get(prevFirstId);
      if (anchorRowIdx !== undefined) {
        virtualizer.scrollToIndex(anchorRowIdx, { align: 'start' });
      }
      return;
    }

    // 3. New message(s) appended at bottom -> keep pinned if near bottom or sent by self
    if (lastId && lastId !== prevLastId) {
      const sentBySelf = lastMsg?.senderId === selfUserId;
      if (isNearBottomRef.current || sentBySelf) {
        virtualizer.scrollToIndex(rows.length - 1, { align: 'end' });
        window.requestAnimationFrame(() => {
          const el = scrollContainerRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }
    }
  }, [room.roomId, room.messages, rows.length, rowIndexByMessageId, selfUserId, virtualizer]);

  // Scroll to search result message when highlightMessageId updates
  useEffect(() => {
    if (!highlightMessageId) return;
    const idx = rowIndexByMessageId.get(highlightMessageId);
    if (idx !== undefined) {
      virtualizer.scrollToIndex(idx, { align: 'center', behavior: 'smooth' });
    }
  }, [highlightMessageId, rowIndexByMessageId, virtualizer]);

  useEffect(() => {
    return () => {
      if (jumpHighlightTimerRef.current) {
        window.clearTimeout(jumpHighlightTimerRef.current);
      }
    };
  }, []);

  const handleJumpToMessage = useCallback(
    (messageId: string) => {
      const idx = rowIndexByMessageId.get(messageId);
      if (idx === undefined) return;
      virtualizer.scrollToIndex(idx, { align: 'center', behavior: 'smooth' });
      setJumpHighlightId(messageId);
      if (jumpHighlightTimerRef.current) {
        window.clearTimeout(jumpHighlightTimerRef.current);
      }
      jumpHighlightTimerRef.current = window.setTimeout(() => {
        setJumpHighlightId(null);
      }, 2000);
    },
    [rowIndexByMessageId, virtualizer],
  );

  const effectiveHighlightId = highlightMessageId || jumpHighlightId;
  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 sm:px-6 lg:px-8 py-3 sm:py-4"
      >
        <div className="max-w-4xl mx-auto min-w-0">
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
            <div
              className="relative w-full"
              style={{ height: `${virtualizer.getTotalSize()}px` }}
            >
              {virtualItems.map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) return null;

                return (
                  <div
                    key={row.key}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    {row.kind === 'history-header' ? (
                      <div className="pb-4 pt-1 flex justify-center">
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
                    ) : row.kind === 'date' ? (
                      <div className="py-5 flex items-center gap-4">
                        <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateDivider(row.timestamp, locale, t)}
                        </span>
                        <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                      </div>
                    ) : (
                      <MessageCard
                        message={row.message}
                        senderName={row.senderName}
                        senderAvatarMxcUrl={row.senderAvatarMxcUrl}
                        selfUserId={selfUserId}
                        selfDisplayName={session?.displayName}
                        selfAvatarMxcUrl={session?.avatarMxcUrl}
                        roomMembers={room.members}
                        rawReceipts={room.readReceipts[row.message.id]}
                        isOwn={row.message.senderId === selfUserId}
                        isGroupedWithPrev={row.isGroupedWithPrev}
                        isHighlighted={effectiveHighlightId === row.message.id}
                        repliedMessage={row.repliedMessage}
                        repliedSenderName={row.repliedSenderName}
                        onReply={onReply}
                        onEdit={onEdit}
                        onRedact={onRedact}
                        onToggleReaction={onToggleReaction}
                        onJumpToMessage={handleJumpToMessage}
                        onRetry={onRetry}
                        onRemoveFailed={onRemoveFailed}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Floating Scroll-to-Latest Button */}
      {!isNearBottom && room.messages.length > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-3 right-3 sm:bottom-4 sm:right-5 h-10 sm:h-9 px-3.5 rounded-xl bg-white dark:bg-[#19222E] border border-slate-200 dark:border-slate-700 shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.chat.scrollToLatest}</span>
        </button>
      )}
    </div>
  );
};

export const Timeline = React.memo(TimelineBase);
