import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Loader2, Search, UserPlus, X } from 'lucide-react';
import type { ChatRoom, DirectoryUser } from '../../types';
import { useChat } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import { Avatar } from '../common/Avatar';
import { AppleInput } from '../common/AppleInput';

const MATRIX_USER_ID_REGEX = /^@[^\s:]+:[^\s]+$/;

interface InviteUserModalProps {
  open: boolean;
  room: ChatRoom;
  onClose: () => void;
}

export const InviteUserModal: React.FC<InviteUserModalProps> = ({ open, room, onClose }) => {
  const { inviteUserToRoom, searchDirectoryUsers, pushToast } = useChat();
  const { t } = useI18n();

  const [userIdInput, setUserIdInput] = useState('');
  const [reason, setReason] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [directoryResults, setDirectoryResults] = useState<DirectoryUser[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUserIdInput('');
      setReason('');
      setSearchTerm('');
      setDirectoryResults([]);
      setHasSearched(false);
      setError(null);
      setSubmittingId(null);
    }
  }, [open, room.roomId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingId) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submittingId, onClose]);

  // Debounced user directory search
  useEffect(() => {
    if (!open) return;
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setDirectoryResults([]);
      setHasSearched(false);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchDirectoryUsers(trimmed);
        if (!cancelled) {
          setDirectoryResults(results);
          setHasSearched(true);
        }
      } catch {
        if (!cancelled) {
          setDirectoryResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, searchTerm, searchDirectoryUsers]);

  if (!open) return null;

  const executeInvite = async (targetUserId: string) => {
    const cleanId = targetUserId.trim();
    setError(null);
    if (!MATRIX_USER_ID_REGEX.test(cleanId)) {
      setError(t.invite.errorInvalidUserId);
      return;
    }

    setSubmittingId(cleanId);
    try {
      await inviteUserToRoom(room.roomId, cleanId, reason);
      pushToast('success', interpolate(t.invite.invitedSuccess, { userId: cleanId }));
      if (cleanId === userIdInput.trim()) {
        setUserIdInput('');
        setReason('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite user');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeInvite(userIdInput);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.invite.title}
      className="animate-apple-backdrop fixed inset-0 z-50 bg-slate-950/45 dark:bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={() => {
        if (!submittingId) onClose();
      }}
    >
      <div
        className="animate-apple-modal w-full max-w-none sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-[26px] sm:rounded-[26px] bg-white/95 dark:bg-[#131922]/95 backdrop-blur-2xl border-t sm:border border-slate-200/80 dark:border-white/[0.1] shadow-[0_24px_80px_-16px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_90px_-16px_rgba(0,0,0,0.72)] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-7 space-y-5 my-0 sm:my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-300/80 dark:bg-slate-700" />
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {t.invite.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.invite.subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(submittingId)}
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 sm:h-8 sm:w-8 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Directory Search */}
        <div className="space-y-2">
          <AppleInput
            type="search"
            compact
            leadingIcon={<Search className="h-4 w-4" />}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t.invite.searchPlaceholder}
          />

          {searching && (
            <div className="py-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{t.invite.searchLoading}</span>
            </div>
          )}

          {!searching && hasSearched && directoryResults.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
              {t.invite.searchEmpty}
            </p>
          )}

          {directoryResults.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {directoryResults.map((user) => {
                const existing = room.members[user.userId];
                const isJoined = existing?.membership === 'join';
                const isInvited = existing?.membership === 'invite';
                const isBusy = submittingId === user.userId;

                return (
                  <div
                    key={user.userId}
                    className="px-3 py-2 flex items-center justify-between gap-2.5 bg-slate-50/50 dark:bg-slate-900/40"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Avatar
                        id={user.userId}
                        label={user.displayName || user.userId}
                        mxcUrl={user.avatarMxcUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {user.displayName || user.userId}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {user.userId}
                        </div>
                      </div>
                    </div>

                    {isJoined || isInvited ? (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <Check className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                        <span>{isJoined ? t.invite.alreadyJoined : t.invite.alreadyInvited}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(submittingId)}
                        onClick={() => void executeInvite(user.userId)}
                        className="h-8 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <UserPlus className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{t.invite.buttonLabel}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="h-px bg-slate-200/80 dark:bg-slate-800" />

        {/* Direct Matrix ID Invite Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <AppleInput
            id="invite-userid-input"
            type="text"
            label={t.invite.userIdLabel}
            monospace
            value={userIdInput}
            onChange={(e) => setUserIdInput(e.target.value)}
            placeholder={t.invite.userIdPlaceholder}
          />

          <AppleInput
            id="invite-reason-input"
            type="text"
            label={t.invite.reasonLabel}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t.invite.reasonPlaceholder}
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={Boolean(submittingId)}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t.common.close}
            </button>
            <button
              type="submit"
              disabled={Boolean(submittingId) || !userIdInput.trim()}
              className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {submittingId && submittingId === userIdInput.trim() ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {submittingId && submittingId === userIdInput.trim()
                  ? t.invite.sending
                  : t.invite.sendInvite}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
