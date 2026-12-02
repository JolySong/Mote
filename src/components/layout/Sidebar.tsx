import React, { useMemo, useState } from 'react';
import {
  Check,
  LogOut,
  Plus,
  Search,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import type { RoomFilter } from '../../types';
import { formatMatrixLocalpart } from '../../api/matrix';
import { Avatar } from '../common/Avatar';
import { BrandIcon } from '../common/BrandIcon';
import { ThemeToggle } from '../common/ThemeToggle';
import { LocaleToggle } from '../common/LocaleToggle';
import { RoomListItem } from './RoomListItem';

interface SidebarProps {
  onOpenRoomModal: () => void;
  onOpenProfileModal: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenRoomModal, onOpenProfileModal }) => {
  const {
    session,
    rooms,
    activeRoomId,
    syncStatus,
    selectRoom,
    signOut,
    acceptInvite,
    declineInvite,
    pushToast,
  } = useChat();
  const { t } = useI18n();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RoomFilter>('all');
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);

  const { joinedRooms, invitedRooms } = useMemo(() => {
    const all = Object.values(rooms);
    const invited = all
      .filter((r) => r.membership === 'invite')
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs);

    const normalizedQuery = query.trim().toLowerCase();
    const joined = all
      .filter((r) => r.membership === 'join')
      .filter((r) => {
        if (filter === 'direct' && !r.isDirect) return false;
        if (filter === 'rooms' && r.isDirect) return false;
        if (filter === 'unread' && r.unreadCount === 0) return false;
        if (!normalizedQuery) return true;
        const hay = `${r.name} ${r.canonicalAlias || ''} ${r.topic || ''} ${r.roomId}`.toLowerCase();
        return hay.includes(normalizedQuery);
      })
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs);

    return { joinedRooms: joined, invitedRooms: invited };
  }, [rooms, query, filter]);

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

  const syncLabel =
    syncStatus === 'connected'
      ? t.sync.connected
      : syncStatus === 'reconnecting'
        ? t.sync.reconnecting
        : syncStatus === 'error'
          ? t.sync.error
          : t.sync.connecting;

  const userDisplay =
    session?.displayName || (session ? formatMatrixLocalpart(session.userId) : '');

  return (
    <aside className="h-full w-full flex flex-col bg-[#F1F3F6] dark:bg-[#0F141B] border-r border-slate-200/80 dark:border-slate-800/90">
      {/* Top Brand + New Room Action */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5">
          <BrandIcon size="sm" />
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {t.common.appName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
              {syncStatus === 'error' || syncStatus === 'reconnecting' ? (
                <WifiOff className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : null}
              <span className="truncate">{syncLabel}</span>
              {session?.serverDisplayName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono truncate">{session.serverDisplayName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenRoomModal}
          className="h-9 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.sidebar.newRoom}</span>
        </button>
      </div>

      {/* Search + Segmented Filter Tabs */}
      <div className="px-4 pb-3 space-y-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.sidebar.searchPlaceholder}
            className="w-full h-9 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#141B24] pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-800/70">
          {filterTabs.map((tab) => {
            const active = filter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilter(tab.value)}
                className={`py-1.5 px-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Invites + Room List */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-4">
        {invitedRooms.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.sidebar.invitesHeader} ·{' '}
              <span className="font-mono tabular-nums">{invitedRooms.length}</span>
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
                      className="flex-1 h-8 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t.sidebar.acceptInvite}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleInviteAction(invite.roomId, 'decline')}
                      className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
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
                onSelect={selectRoom}
              />
            ))}
          </div>
        ) : (
          <div className="px-3 py-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {query || filter !== 'all' ? t.sidebar.emptySearchTitle : t.sidebar.emptyRoomsTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {query || filter !== 'all' ? t.sidebar.emptySearchDesc : t.sidebar.emptyRoomsDesc}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Profile + Appearance/Language Controls */}
      {session && (
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/90 bg-white/70 dark:bg-[#111720] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <LocaleToggle />
            <ThemeToggle compact />
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={onOpenProfileModal}
              title={t.profile.openSettings}
              className="min-w-0 flex-1 -ml-1.5 px-1.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 text-left transition-colors group"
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
              <Settings
                className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              title={t.auth.signOut}
              aria-label={t.auth.signOut}
              className="h-9 w-9 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
