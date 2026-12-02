import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Loader2, Trash2, X } from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { formatMatrixLocalpart } from '../../api/matrix';
import { interpolate, useI18n } from '../../i18n';
import { Avatar } from '../common/Avatar';

const MAX_AVATAR_BYTES = 10 * 1024 * 1024; // 10 MB

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({ open, onClose }) => {
  const { session, updateMyProfile, pushToast } = useChat();
  const { t } = useI18n();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !session) return;
    setDisplayName(session.displayName || formatMatrixLocalpart(session.userId));
    setSelectedFile(null);
    setRemoveAvatar(false);
    setUploadProgress(null);
    setError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [open, session]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open || !session) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError(t.profile.errorAvatarType);
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError(t.profile.errorAvatarTooLarge);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setSelectedFile(file);
    setRemoveAvatar(false);
  };

  const handleRemoveAvatar = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setSelectedFile(null);
    setRemoveAvatar(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    setUploadProgress(selectedFile ? 1 : null);

    try {
      await updateMyProfile({
        displayName,
        avatarFile: selectedFile,
        removeAvatar,
        onUploadProgress: (pct) => setUploadProgress(pct),
      });
      pushToast('success', t.profile.savedSuccess);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const hasCurrentAvatar = Boolean(!removeAvatar && (previewUrl || session.avatarMxcUrl));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.profile.title}
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {t.profile.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.profile.subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t.common.close}
            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Avatar Editor */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.profile.avatarLabel}
            </div>
            <div className="flex items-center gap-4">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={displayName || session.userId}
                  className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="h-16 w-16 flex items-center justify-center shrink-0">
                  <Avatar
                    id={session.userId}
                    label={displayName || session.userId}
                    mxcUrl={removeAvatar ? undefined : session.avatarMxcUrl}
                    size="lg"
                  />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.profile.uploadAvatar}</span>
                  </button>

                  {hasCurrentAvatar && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRemoveAvatar}
                      className="h-9 px-3 rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.profile.removeAvatar}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t.profile.avatarHint}
                </p>
              </div>
            </div>

            {uploadProgress !== null && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-300">
                  <span>{interpolate(t.profile.uploadingAvatar, { progress: uploadProgress })}</span>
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

          {/* Display Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="profile-displayname-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.profile.displayNameLabel}
            </label>
            <input
              id="profile-displayname-input"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.profile.displayNamePlaceholder}
              className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {/* Account Identity Metadata */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                {t.profile.matrixIdLabel}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                {session.userId}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                {t.profile.homeserverLabel}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                {session.serverDisplayName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                {t.profile.deviceIdLabel}
              </span>
              <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                {session.deviceId}
              </span>
            </div>
          </div>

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
              disabled={saving}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{saving ? t.profile.saving : t.profile.saveButton}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
