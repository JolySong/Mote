import React, { useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';

interface JoinCreateRoomModalProps {
  open: boolean;
  onClose: () => void;
}

export const JoinCreateRoomModal: React.FC<JoinCreateRoomModalProps> = ({ open, onClose }) => {
  const { joinRoomByIdOrAlias, createNewRoom } = useChat();
  const { t } = useI18n();

  const [tab, setTab] = useState<'join' | 'create'>('join');
  const [joinAddress, setJoinAddress] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomTopic, setRoomTopic] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [enableEncryption, setEnableEncryption] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      if (tab === 'join') {
        if (!joinAddress.trim()) {
          setBusy(false);
          return;
        }
        await joinRoomByIdOrAlias(joinAddress);
      } else {
        if (!roomName.trim()) {
          setBusy(false);
          return;
        }
        await createNewRoom({
          name: roomName,
          topic: roomTopic,
          isPrivate,
          enableEncryption,
        });
      }
      setJoinAddress('');
      setRoomName('');
      setRoomTopic('');
      setEnableEncryption(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.roomModal.title}
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141B24] border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
            {t.roomModal.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 flex items-center justify-center"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Switch */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'join'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.roomModal.tabJoin}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'create'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.roomModal.tabCreate}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'join' ? (
            <div className="space-y-1.5">
              <label
                htmlFor="join-room-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.roomModal.joinInputLabel}
              </label>
              <input
                id="join-room-input"
                type="text"
                autoFocus
                value={joinAddress}
                onChange={(e) => setJoinAddress(e.target.value)}
                placeholder={t.roomModal.joinInputPlaceholder}
                className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
              />
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="create-room-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.roomModal.createNameLabel}
                </label>
                <input
                  id="create-room-name"
                  type="text"
                  autoFocus
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={t.roomModal.createNamePlaceholder}
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="create-room-topic"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.roomModal.createTopicLabel}
                </label>
                <input
                  id="create-room-topic"
                  type="text"
                  value={roomTopic}
                  onChange={(e) => setRoomTopic(e.target.value)}
                  placeholder={t.roomModal.createTopicPlaceholder}
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                />
              </div>

              <div className="space-y-2.5 pt-0.5">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <span>{t.roomModal.createPrivateLabel}</span>
                </label>

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1.5">
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={enableEncryption}
                      onChange={(e) => setEnableEncryption(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                    />
                    <span>{t.roomModal.createEncryptLabel}</span>
                  </label>
                  <p className="pl-6 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.roomModal.createEncryptHint}
                  </p>
                </div>
              </div>
            </div>
          )}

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
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>
                {tab === 'join'
                  ? busy
                    ? t.roomModal.joining
                    : t.roomModal.joinButton
                  : busy
                    ? t.roomModal.creating
                    : t.roomModal.createButton}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
