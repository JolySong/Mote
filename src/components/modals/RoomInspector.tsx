import React, { useMemo, useState } from 'react';
import { Lock, LockOpen, LogOut, ShieldAlert, X } from 'lucide-react';
import type { ChatRoom } from '../../types';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { Avatar } from '../common/Avatar';

interface RoomInspectorProps {
  room: ChatRoom;
  onClose: () => void;
}

export const RoomInspector: React.FC<RoomInspectorProps> = ({ room, onClose }) => {
  const { session, leaveActiveRoom, pushToast } = useChat();
  const { t } = useI18n();
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const joinedMembers = useMemo(
    () =>
      Object.values(room.members)
        .filter((m) => m.membership === 'join')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [room.members],
  );

  const handleLeave = async () => {
    setLeaving(true);
    try {
      await leaveActiveRoom(room.roomId);
      onClose();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to leave room');
      setLeaving(false);
      setConfirmingLeave(false);
    }
  };

  return (
    <aside className="h-full w-full lg:w-80 bg-white dark:bg-[#111720] border-l border-slate-200/80 dark:border-slate-800/90 flex flex-col shrink-0">
      <div className="h-16 px-4 border-b border-slate-200/80 dark:border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {t.inspector.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="h-9 w-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* About Section */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.inspector.aboutSection}
          </h3>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">{t.inspector.topicLabel}</div>
              <p className="mt-0.5 text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {room.topic || t.inspector.noTopic}
              </p>
            </div>
            {room.canonicalAlias && (
              <div>
                <div className="text-slate-500 dark:text-slate-400">{t.inspector.aliasLabel}</div>
                <div className="mt-0.5 font-mono text-slate-800 dark:text-slate-200 break-all">
                  {room.canonicalAlias}
                </div>
              </div>
            )}
            <div>
              <div className="text-slate-500 dark:text-slate-400">{t.inspector.roomIdLabel}</div>
              <div className="mt-0.5 font-mono text-slate-700 dark:text-slate-300 break-all">
                {room.roomId}
              </div>
            </div>
          </div>
        </section>

        <div className="h-px bg-slate-200/80 dark:bg-slate-800" />

        {/* Encryption & Device Keys */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.inspector.encryptionSection}
          </h3>

          <div
            className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
              room.encryption.isEncrypted
                ? 'border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30'
                : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              {room.encryption.isEncrypted ? (
                <>
                  <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{t.inspector.encryptionEnabled}</span>
                </>
              ) : (
                <>
                  <LockOpen className="h-4 w-4 text-slate-500 shrink-0" />
                  <span>{t.inspector.encryptionDisabled}</span>
                </>
              )}
            </div>

            {room.encryption.isEncrypted && (
              <>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.inspector.algorithmLabel}
                    </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      {room.encryption.algorithm || 'm.megolm.v1.aes-sha2'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.inspector.deviceIdLabel}
                    </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      {session?.deviceId || 'WEB'}
                    </span>
                  </div>
                  <div className="pt-1">
                    <div className="text-slate-500 dark:text-slate-400">
                      {t.inspector.keyStatusLabel}
                    </div>
                    <div className="mt-0.5 flex items-start gap-1.5 font-medium text-amber-900 dark:text-amber-200">
                      <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{t.inspector.keyStatusWebFallback}</span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-amber-900/85 dark:text-amber-200/80">
                  {t.inspector.keyStatusNotice}
                </p>
              </>
            )}
          </div>
        </section>

        <div className="h-px bg-slate-200/80 dark:bg-slate-800" />

        {/* Members Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <h3 className="font-semibold text-slate-500 dark:text-slate-400">
              {t.inspector.membersSection}
            </h3>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {Math.max(room.memberCount, joinedMembers.length)}
            </span>
          </div>

          <div className="space-y-2">
            {joinedMembers.slice(0, 40).map((member) => (
              <div key={member.userId} className="flex items-center gap-2.5">
                <Avatar
                  id={member.userId}
                  label={member.displayName}
                  mxcUrl={member.avatarMxcUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {member.displayName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {member.userId}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Footer Leave Action */}
      <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/90">
        {!confirmingLeave ? (
          <button
            type="button"
            onClick={() => setConfirmingLeave(true)}
            className="w-full h-10 rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t.inspector.leaveRoom}</span>
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-300 text-center">
              {t.inspector.leaveConfirm}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={leaving}
                onClick={() => setConfirmingLeave(false)}
                className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={leaving}
                onClick={() => void handleLeave()}
                className="flex-1 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
