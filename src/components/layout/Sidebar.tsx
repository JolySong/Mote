import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  LogOut,
  NotebookPen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { formatRoomTimestamp, useI18n } from '../../i18n';
import type { ChatRoom, RoomFilter } from '../../types';
import { formatMatrixLocalpart, resolvePersonalAssistantName } from '../../api/matrix';
import { readAllDrafts, subscribeDrafts } from '../../utils/drafts';
import { Avatar } from '../common/Avatar';
import { EmojiText } from '../common/UnifiedEmoji';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { RoomListItem } from './RoomListItem';

interface SidebarProps {
  onOpenRoomModal: () => void;
  onOpenProfileModal: () => void;
}

const SidebarBase: React.FC<SidebarProps> = ({ onOpenRoomModal, onOpenProfileModal }) => {
  const {
    session,
    rooms,
    activeRoomId,
    personalNotesRoomId,
    isOpeningPersonalNotes,
    selectRoom,
    openPersonalNotes,
    signOut,
    acceptInvite,
    declineInvite,
    pushToast,
  } = useChat();
  const { locale, t } = useI18n();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RoomFilter>('all');
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    readAllDrafts(session?.userId),
  );

  useEffect(() => {
    setDrafts(readAllDrafts(session?.userId));
    return subscribeDrafts(() => {
      setDrafts(readAllDrafts(session?.userId));
    });
  }, [session?.userId]);

  const personalNotesRoom: ChatRoom | undefined =
    personalNotesRoomId && rooms[personalNotesRoomId]?.membership === 'join'
      ? rooms[personalNotesRoomId]
      : undefined;

  const { joinedRooms, invitedRooms, showPersonalAssistant, totalUnreadCount } = useMemo(() => {
    const all = Object.values(rooms);
    const invited = all
      .filter((r) => r.membership === 'invite')
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs);

    const totalUnread = all
      .filter((r) => r.membership === 'join')
      .reduce((sum, r) => sum + (r.unreadCount > 0 ? r.unreadCount : 0), 0);

    const normalizedQuery = query.trim().toLowerCase();

    const joined = all
      .filter((r) => r.membership === 'join' && r.roomId !== personalNotesRoomId)
      .filter((r) => {
        if (filter === 'direct' && !r.isDirect) return false;
        if (filter === 'rooms' && r.isDirect) return false;
        if (filter === 'unread' && r.unreadCount === 0) return false;
        if (!normalizedQuery) return true;
        const hay = `${r.name} ${r.canonicalAlias || ''} ${r.topic || ''} ${r.roomId}`.toLowerCase();
        return hay.includes(normalizedQuery);
      })
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs);

    const matchesAssistantQuery =
      !normalizedQuery ||
      `${t.assistant.name} ${t.assistant.sidebarSubtitle} ${personalNotesRoom?.name || ''} personal notes assistant 个人助手 备忘 记录`
        .toLowerCase()
        .includes(normalizedQuery);

    const visibleInFilter =
      filter === 'all' ||
      filter === 'direct' ||
      (filter === 'unread' && (personalNotesRoom?.unreadCount || 0) > 0);

    return {
      joinedRooms: joined,
      invitedRooms: invited,
      showPersonalAssistant: visibleInFilter && matchesAssistantQuery,
      totalUnreadCount: totalUnread,
    };
  }, [rooms, personalNotesRoomId, personalNotesRoom, query, filter, t.assistant.name, t.assistant.sidebarSubtitle]);

  const filterTabs: Array<{ value: RoomFilter; label: string }> = [
    { value: 'all', label: t.sidebar.filterAll },
    { value: 'direct', label: t.sidebar.filterDirect },
    { value: 'rooms', label: t.sidebar.filterRooms },
    { value: 'unread', label: t.sidebar.filterUnread },
  ];

  const handleInviteAction = async (roomId: string, action: 'accept' | 'decline') => {
    setBusyInviteId(roomId);
    try {
      if (action === 'accept') {
        await acceptInvite(roomId);
      } else {
        await declineInvite(roomId);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleOpenPersonalNotes = async () => {
    try {
      await openPersonalNotes({
        name: t.assistant.name,
        topic: t.assistant.topic,
      });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : t.assistant.openFailed);
    }
  };

  const userDisplay =
    session?.displayName || (session ? formatMatrixLocalpart(session.userId) : '');

  const personalLastMsg = personalNotesRoom?.messages[personalNotesRoom.messages.length - 1];
  let personalPreview = t.assistant.sidebarSubtitle;
  if (personalLastMsg) {
    if (personalLastMsg.type === 'redacted') {
      personalPreview = t.chat.messageRedacted;
    } else if (personalLastMsg.msgtype === 'm.image') {
      personalPreview = `${t.sidebar.mediaImagePreview} ${personalLastMsg.body || ''}`.trim();
    } else if (personalLastMsg.msgtype === 'm.sticker') {
      personalPreview = `${t.sidebar.mediaStickerPreview} ${personalLastMsg.body || ''}`.trim();
    } else if (personalLastMsg.msgtype === 'm.video') {
      personalPreview = `${t.sidebar.mediaVideoPreview} ${personalLastMsg.body || ''}`.trim();
    } else if (personalLastMsg.msgtype === 'm.audio') {
      personalPreview = `${t.sidebar.mediaAudioPreview} ${personalLastMsg.body || ''}`.trim();
    } else if (personalLastMsg.msgtype === 'm.file') {
      personalPreview = `${t.sidebar.mediaFilePreview} ${personalLastMsg.filename || personalLastMsg.body || ''}`.trim();
    } else if (personalLastMsg.body) {
      personalPreview = personalLastMsg.body;
    }
  }

  const personalDisplayName = resolvePersonalAssistantName(
    personalNotesRoom?.name,
    t.assistant.name,
  );
  const isPersonalActive = Boolean(personalNotesRoomId && activeRoomId === personalNotesRoomId);

  return (
    <aside className="h-full w-full flex flex-col bg-[#F1F3F6] dark:bg-[#0F141B] border-r border-slate-200/80 dark:border-slate-800/90">
      {/* Top Search + Integrated Join/Create Action + Filter Tabs */}
      <div className="px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.sidebar.searchPlaceholder}
              className="w-full h-10 sm:h-9 rounded-xl sm:rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#141B24] pl-9 pr-3 text-[16px] sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onOpenRoomModal}
            title={t.sidebar.newRoom}
            aria-label={t.sidebar.newRoom}
            className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl sm:rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <Plus className="h-4.5 w-4.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 sm:p-0.5 rounded-xl sm:rounded-lg bg-slate-200/60 dark:bg-slate-800/70">
          {filterTabs.map((tab) => {
            const active = filter === tab.value;
            const showUnreadBadge = tab.value === 'unread' && totalUnreadCount > 0;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilter(tab.value)}
                className={`py-2 sm:py-1.5 px-1 rounded-lg sm:rounded-md text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 min-w-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {showUnreadBadge && (
                  <span className="shrink-0 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white font-mono tabular-nums text-[10px] font-bold inline-flex items-center justify-center leading-none">
                    {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Pinned Personal Assistant + Invites + Room List */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-3">
        {/* Pinned Personal Assistant (Self-Chat / Notes) */}
        {showPersonalAssistant && (
          <button
            type="button"
            disabled={isOpeningPersonalNotes}
            onClick={() => void handleOpenPersonalNotes()}
            className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors border focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-70 ${
              isPersonalActive
                ? 'bg-white dark:bg-[#19222E] border-teal-600/35 dark:border-teal-400/30 shadow-xs'
                : 'bg-white/65 dark:bg-[#141B24]/70 border-slate-200/75 dark:border-slate-800/80 hover:bg-white dark:hover:bg-[#19222E]'
            }`}
          >
            {personalNotesRoom?.avatarMxcUrl ? (
              <Avatar
                id={personalNotesRoom.roomId}
                label={personalDisplayName}
                mxcUrl={personalNotesRoom.avatarMxcUrl}
                size="md"
              />
            ) : (
              <div className="h-10 w-10 rounded-xl bg-teal-600/12 dark:bg-teal-400/12 border border-teal-600/20 dark:border-teal-400/20 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                {isOpeningPersonalNotes ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <NotebookPen className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {personalDisplayName}
                </span>
                {personalNotesRoom && personalNotesRoom.lastActivityTs > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {formatRoomTimestamp(personalNotesRoom.lastActivityTs, locale, t)}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {isOpeningPersonalNotes ? (
                    t.assistant.opening
                  ) : !isPersonalActive &&
                    personalNotesRoom &&
                    drafts[personalNotesRoom.roomId]?.trim() ? (
                    <>
                      <span className="font-semibold text-rose-600 dark:text-rose-400 mr-1">
                        {t.sidebar.draftPrefix}
                      </span>
                      <EmojiText text={drafts[personalNotesRoom.roomId].trim()} />
                    </>
                  ) : (
                    <EmojiText text={personalPreview} />
                  )}
                </p>
                {(personalNotesRoom?.unreadCount || 0) > 0 && (
                  <span
                    aria-label={`${personalNotesRoom!.unreadCount} unread`}
                    className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white font-mono tabular-nums text-[11px] font-bold inline-flex items-center justify-center leading-none shadow-[0_1px_4px_rgba(239,68,68,0.45)]"
                  >
                    {personalNotesRoom!.unreadCount > 99 ? '99+' : personalNotesRoom!.unreadCount}
                  </span>
                )}
              </div>
            </div>
          </button>
        )}

        {invitedRooms.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t.sidebar.invitesHeader}</span>
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white font-mono tabular-nums text-[10px] font-bold inline-flex items-center justify-center leading-none">
                {invitedRooms.length > 99 ? '99+' : invitedRooms.length}
              </span>
            </div>
            {invitedRooms.map((invite) => {
              const busy = busyInviteId === invite.roomId;
              return (
                <div
                  key={invite.roomId}
                  className="rounded-xl bg-white dark:bg-[#141B24] border border-slate-200/90 dark:border-slate-800 p-3 space-y-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      id={invite.roomId}
                      label={invite.name || t.common.unnamedRoom}
                      mxcUrl={invite.avatarMxcUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {invite.name || invite.canonicalAlias || t.common.unnamedRoom}
                      </div>
                      {invite.inviterId && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {t.sidebar.invitedBy} {formatMatrixLocalpart(invite.inviterId)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleInviteAction(invite.roomId, 'accept')}
                      className="flex-1 h-10 sm:h-8 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t.sidebar.acceptInvite}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleInviteAction(invite.roomId, 'decline')}
                      className="flex-1 h-10 sm:h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{t.sidebar.declineInvite}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {joinedRooms.length > 0 ? (
          <div className="space-y-1">
            {joinedRooms.map((room) => (
              <RoomListItem
                key={room.roomId}
                room={room}
                isActive={room.roomId === activeRoomId}
                draftText={drafts[room.roomId]}
                onSelect={selectRoom}
              />
            ))}
          </div>
        ) : !showPersonalAssistant ? (
          <div className="px-3 py-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {query || filter !== 'all' ? t.sidebar.emptySearchTitle : t.sidebar.emptyRoomsTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {query || filter !== 'all' ? t.sidebar.emptySearchDesc : t.sidebar.emptyRoomsDesc}
            </p>
          </div>
        ) : null}
      </div>

      {/* Bottom Profile Center Trigger + Sign Out */}
      {session && (
        <div className="px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/80 dark:border-slate-800/90 bg-white/70 dark:bg-[#111720] shrink-0">
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={onOpenProfileModal}
              title={t.profile.openSettings}
              className="min-w-0 flex-1 -ml-1.5 px-1.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors"
            >
              <Avatar
                id={session.userId}
                label={userDisplay}
                mxcUrl={session.avatarMxcUrl}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {userDisplay}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {session.userId}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() => void signOut()}
                title={t.auth.signOut}
                aria-label={t.auth.signOut}
                className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors shrink-0"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export const Sidebar = React.memo(SidebarBase);
