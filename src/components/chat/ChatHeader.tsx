import React from 'react';
import { ChevronLeft, Info, Lock, LockOpen, NotebookPen, Search, UserPlus } from 'lucide-react';
import type { ChatRoom } from '../../types';
import { useCryptoStatus } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import { resolvePersonalAssistantName } from '../../api/matrix';
import { Avatar } from '../common/Avatar';
import { EmojiText } from '../common/UnifiedEmoji';

interface ChatHeaderProps {
  room: ChatRoom;
  isPersonalNotes?: boolean;
  isInspectorOpen: boolean;
  isSearchOpen: boolean;
  onToggleSearch: () => void;
  onToggleInspector: () => void;
  onOpenInvite: () => void;
  onBackMobile: () => void;
}

const ChatHeaderBase: React.FC<ChatHeaderProps> = ({
  room,
  isPersonalNotes = false,
  isInspectorOpen,
  isSearchOpen,
  onToggleSearch,
  onToggleInspector,
  onOpenInvite,
  onBackMobile,
}) => {
  const cryptoStatus = useCryptoStatus();
  const { t } = useI18n();
  const cryptoReady = cryptoStatus.state === 'ready';
  const displayName = isPersonalNotes
    ? resolvePersonalAssistantName(room.name, t.assistant.name)
    : room.name || room.canonicalAlias || t.common.unnamedRoom;

  return (
    <header className="min-h-14 sm:min-h-16 pt-[env(safe-area-inset-top)] px-2.5 sm:px-4 lg:px-6 bg-white/95 dark:bg-[#131922]/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800/90 shrink-0">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label={t.common.back}
            className="lg:hidden h-10 w-10 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          {isPersonalNotes && !room.avatarMxcUrl ? (
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-teal-600/12 dark:bg-teal-400/12 border border-teal-600/20 dark:border-teal-400/20 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <NotebookPen className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
            </div>
          ) : (
            <Avatar id={room.roomId} label={displayName} mxcUrl={room.avatarMxcUrl} size="md" />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                <EmojiText text={displayName} />
              </h1>
            </div>
            {isPersonalNotes ? (
              <div className="text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {t.assistant.headerSubtitle}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className="tabular-nums whitespace-nowrap">
                  {interpolate(t.chat.membersCount, { count: Math.max(room.memberCount, 1) })}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  {room.encryption.isEncrypted ? (
                    <>
                      <Lock
                        className={`h-3 w-3 shrink-0 ${
                          cryptoReady
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`hidden sm:inline ${
                          cryptoReady
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {t.chat.encryptedRoom}
                      </span>
                    </>
                  ) : (
                    <>
                      <LockOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">{t.chat.unencryptedRoom}</span>
                    </>
                  )}
                </span>
                {room.topic && (
                  <>
                    <span className="hidden md:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden md:inline truncate">
                      <EmojiText text={room.topic} />
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSearch}
            aria-pressed={isSearchOpen}
            title={t.chat.searchButton}
            aria-label={t.chat.searchButton}
            className={`h-10 w-10 sm:h-9 sm:w-9 rounded-xl sm:rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              isSearchOpen
                ? 'border-teal-600/40 bg-teal-50 text-teal-800 dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          </button>

          {!isPersonalNotes && (
            <button
              type="button"
              onClick={onOpenInvite}
              title={t.invite.buttonLabel}
              aria-label={t.invite.buttonLabel}
              className="h-10 w-10 sm:h-9 sm:w-auto sm:px-3 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.invite.buttonLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={isInspectorOpen}
            aria-label={t.chat.roomDetails}
            title={t.chat.roomDetails}
            className={`h-10 w-10 sm:h-9 sm:w-auto sm:px-3 rounded-xl sm:rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isInspectorOpen
                ? 'border-teal-600/40 bg-teal-50 text-teal-800 dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Info className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t.chat.roomDetails}</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export const ChatHeader = React.memo(ChatHeaderBase);
