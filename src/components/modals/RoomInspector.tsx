import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Loader2,
  Lock,
  LockOpen,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { ChatRoom, RoomJoinRule } from '../../types';
import { useChat } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import { formatKeyFingerprint, resolvePersonalAssistantName } from '../../api/matrix';
import { Avatar } from '../common/Avatar';

const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

interface RoomInspectorProps {
  room: ChatRoom;
  isPersonalNotes?: boolean;
  onClose: () => void;
  onOpenInvite: () => void;
}

export const RoomInspector: React.FC<RoomInspectorProps> = ({
  room,
  isPersonalNotes = false,
  onClose,
  onOpenInvite,
}) => {
  const {
    session,
    cryptoStatus,
    leaveActiveRoom,
    updateRoomSettings,
    enableRoomEncryption,
    pushToast,
  } = useChat();
  const { t } = useI18n();
  const isCryptoReady = cryptoStatus.state === 'ready';
  const isCryptoInit = cryptoStatus.state === 'initializing' || cryptoStatus.state === 'idle';
  const fingerprint = formatKeyFingerprint(cryptoStatus.ed25519Key);

  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmingEncrypt, setConfirmingEncrypt] = useState(false);
  const [enablingEncrypt, setEnablingEncrypt] = useState(false);

  // Room settings edit state
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(room.name || '');
  const [topicInput, setTopicInput] = useState(room.topic || '');
  const [joinRuleInput, setJoinRuleInput] = useState<RoomJoinRule>(room.joinRule || 'invite');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditing(false);
    setConfirmingLeave(false);
    setConfirmingEncrypt(false);
    setSettingsError(null);
  }, [room.roomId]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  const { joinedMembers, invitedMembers } = useMemo(() => {
    const all = Object.values(room.members);
    return {
      joinedMembers: all
        .filter((m) => m.membership === 'join')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      invitedMembers: all
        .filter((m) => m.membership === 'invite')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    };
  }, [room.members]);

  const startEditing = () => {
    setNameInput(
      isPersonalNotes
        ? resolvePersonalAssistantName(room.name, t.assistant.name)
        : room.name || '',
    );
    setTopicInput(room.topic || '');
    setJoinRuleInput(room.joinRule || 'invite');
    setAvatarFile(null);
    setRemoveAvatar(false);
    setSettingsError(null);
    setUploadProgress(null);
    setAvatarPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setEditing(true);
  };

  const cancelEditing = () => {
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
      setAvatarPreviewUrl(null);
    }
    setAvatarFile(null);
    setRemoveAvatar(false);
    setSettingsError(null);
    setEditing(false);
  };

  const handleRoomAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSettingsError(null);

    if (!file.type.startsWith('image/')) {
      setSettingsError(t.profile.errorAvatarType);
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setSettingsError(t.profile.errorAvatarTooLarge);
      return;
    }

    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    setAvatarPreviewUrl(URL.createObjectURL(file));
    setAvatarFile(file);
    setRemoveAvatar(false);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSavingSettings(true);
    setUploadProgress(avatarFile ? 1 : null);

    try {
      await updateRoomSettings(room.roomId, {
        name: nameInput,
        topic: topicInput,
        joinRule: joinRuleInput,
        avatarFile,
        removeAvatar,
        onUploadProgress: (pct) => setUploadProgress(pct),
      });
      pushToast('success', t.roomSettings.savedSuccess);
      cancelEditing();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to update room settings');
    } finally {
      setSavingSettings(false);
      setUploadProgress(null);
    }
  };

  const handleEnableEncryption = async () => {
    setEnablingEncrypt(true);
    try {
      await enableRoomEncryption(room.roomId);
      pushToast('success', t.inspector.encryptionEnabledSuccess);
      setConfirmingEncrypt(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to enable encryption');
    } finally {
      setEnablingEncrypt(false);
    }
  };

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

  const hasRoomAvatar = Boolean(!removeAvatar && (avatarPreviewUrl || room.avatarMxcUrl));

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
        {/* Quick Actions: Invite + Room Settings */}
        <div className={isPersonalNotes ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
          {!isPersonalNotes && (
            <button
              type="button"
              onClick={onOpenInvite}
              className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.invite.buttonLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => (editing ? cancelEditing() : startEditing())}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              editing
                ? 'border-teal-600/40 bg-teal-50 text-teal-800 dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{editing ? t.roomSettings.cancelEdit : t.roomSettings.editButton}</span>
          </button>
        </div>

        {/* Room Settings Editor OR Read-Only About Section */}
        {editing ? (
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.roomSettings.sectionTitle}
            </h3>

            {/* Room Avatar */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.roomSettings.avatarLabel}
              </div>
              <div className="flex items-center gap-3">
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt={nameInput || room.roomId}
                    className="h-12 w-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <Avatar
                    id={room.roomId}
                    label={nameInput || room.name || t.common.unnamedRoom}
                    mxcUrl={removeAvatar ? undefined : room.avatarMxcUrl}
                    size="lg"
                  />
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleRoomAvatarChange}
                  />
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.roomSettings.uploadAvatar}</span>
                  </button>
                  {hasRoomAvatar && (
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => {
                        if (avatarPreviewUrl) {
                          URL.revokeObjectURL(avatarPreviewUrl);
                          setAvatarPreviewUrl(null);
                        }
                        setAvatarFile(null);
                        setRemoveAvatar(true);
                      }}
                      aria-label={t.roomSettings.removeAvatar}
                      title={t.roomSettings.removeAvatar}
                      className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-300">
                    {interpolate(t.profile.uploadingAvatar, { progress: uploadProgress })}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Room Name */}
            <div className="space-y-1">
              <label
                htmlFor="room-settings-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.roomSettings.nameLabel}
              </label>
              <input
                id="room-settings-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t.roomSettings.namePlaceholder}
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3 text-xs text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
              />
            </div>

            {/* Room Topic */}
            <div className="space-y-1">
              <label
                htmlFor="room-settings-topic"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.roomSettings.topicLabel}
              </label>
              <textarea
                id="room-settings-topic"
                rows={3}
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder={t.roomSettings.topicPlaceholder}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none resize-none"
              />
            </div>

            {/* Join Rule */}
            <div className="space-y-1">
              <label
                htmlFor="room-settings-joinrule"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.roomSettings.joinRuleLabel}
              </label>
              <select
                id="room-settings-joinrule"
                value={joinRuleInput}
                onChange={(e) => setJoinRuleInput(e.target.value as RoomJoinRule)}
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
              >
                <option value="invite">{t.roomSettings.joinRuleInvite}</option>
                <option value="public">{t.roomSettings.joinRulePublic}</option>
              </select>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.roomSettings.permissionHint}
            </p>

            {settingsError && (
              <div
                role="alert"
                className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settingsError}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={savingSettings}
                onClick={cancelEditing}
                className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="flex-1 h-9 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {savingSettings && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {savingSettings ? t.roomSettings.saving : t.roomSettings.saveButton}
                </span>
              </button>
            </div>
          </form>
        ) : (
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
              {room.joinRule && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {t.roomSettings.joinRuleLabel}
                  </div>
                  <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {room.joinRule === 'public'
                      ? t.roomSettings.joinRulePublic
                      : t.roomSettings.joinRuleInvite}
                  </div>
                </div>
              )}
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
        )}

        <div className="h-px bg-slate-200/80 dark:bg-slate-800" />

        {/* Encryption & Device Keys */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.inspector.encryptionSection}
          </h3>

          <div
            className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
              room.encryption.isEncrypted
                ? isCryptoReady
                  ? 'border-teal-300/70 dark:border-teal-700/60 bg-teal-50/70 dark:bg-teal-950/30'
                  : 'border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30'
                : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              {room.encryption.isEncrypted ? (
                <>
                  <Lock
                    className={`h-4 w-4 shrink-0 ${
                      isCryptoReady
                        ? 'text-teal-600 dark:text-teal-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <span>{t.inspector.encryptionEnabled}</span>
                </>
              ) : (
                <>
                  <LockOpen className="h-4 w-4 text-slate-500 shrink-0" />
                  <span>{t.inspector.encryptionDisabled}</span>
                </>
              )}
            </div>

            {room.encryption.isEncrypted ? (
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
                  {fingerprint && (
                    <div className="pt-0.5">
                      <div className="text-slate-500 dark:text-slate-400">
                        {t.inspector.keyFingerprintLabel}
                      </div>
                      <div className="mt-0.5 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:text-slate-200 break-all">
                        {fingerprint}
                      </div>
                    </div>
                  )}
                  <div className="pt-1">
                    <div className="text-slate-500 dark:text-slate-400">
                      {t.inspector.keyStatusLabel}
                    </div>
                    {isCryptoReady ? (
                      <div className="mt-0.5 flex items-start gap-1.5 font-medium text-teal-800 dark:text-teal-200">
                        <ShieldCheck className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{t.inspector.keyStatusReady}</span>
                      </div>
                    ) : isCryptoInit ? (
                      <div className="mt-0.5 flex items-start gap-1.5 font-medium text-amber-900 dark:text-amber-200">
                        <Loader2 className="h-3.5 w-3.5 mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
                        <span>{t.inspector.keyStatusInitializing}</span>
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-start gap-1.5 font-medium text-amber-900 dark:text-amber-200">
                        <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{cryptoStatus.errorMessage || t.inspector.keyStatusError}</span>
                      </div>
                    )}
                  </div>
                </div>
                <p
                  className={`text-[11px] leading-relaxed ${
                    isCryptoReady
                      ? 'text-teal-900/80 dark:text-teal-200/80'
                      : 'text-amber-900/85 dark:text-amber-200/80'
                  }`}
                >
                  {t.inspector.keyStatusNotice}
                </p>
              </>
            ) : (
              <div className="space-y-2.5 pt-0.5">
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {t.inspector.encryptionIrreversibleHint}
                </p>
                {!confirmingEncrypt ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingEncrypt(true)}
                    className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.inspector.enableEncryption}</span>
                  </button>
                ) : (
                  <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                    <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                      {t.inspector.enableEncryptionConfirm}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={enablingEncrypt}
                        onClick={() => setConfirmingEncrypt(false)}
                        className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        disabled={enablingEncrypt}
                        onClick={() => void handleEnableEncryption()}
                        className="flex-1 h-8 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1"
                      >
                        {enablingEncrypt && (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        )}
                        <span>
                          {enablingEncrypt ? t.inspector.enablingEncryption : t.common.confirm}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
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

          {invitedMembers.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h4 className="font-medium text-slate-500 dark:text-slate-400">
                  {t.invite.invitedMembersHeader}
                </h4>
                <span className="font-mono tabular-nums text-slate-400">
                  {invitedMembers.length}
                </span>
              </div>
              {invitedMembers.map((member) => (
                <div key={member.userId} className="flex items-center gap-2.5 opacity-75">
                  <Avatar
                    id={member.userId}
                    label={member.displayName}
                    mxcUrl={member.avatarMxcUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {member.displayName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {member.userId}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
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
