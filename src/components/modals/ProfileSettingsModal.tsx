import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  Camera,
  Check,
  Download,
  Loader2,
  Pencil,
  Pipette,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { FONT_SIZE_OPTIONS, useTheme } from '../../store/themeStore';
import { formatMatrixLocalpart } from '../../api/matrix';
import { interpolate, useI18n } from '../../i18n';
import { ACCENT_PRESETS } from '../../utils/accentPalette';
import { detectDesktopPlatform } from '../../utils/notifications';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Avatar } from '../common/Avatar';
import { LocaleToggle } from '../common/LocaleToggle';
import { ThemeToggle } from '../common/ThemeToggle';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { AppleInput } from '../common/AppleInput';
import { SecurityDevicesPanel } from './SecurityDevicesPanel';

const MAX_AVATAR_BYTES = 10 * 1024 * 1024; // 10 MB

interface ProfileSettingsModalProps {
  open: boolean;
  initialTab?: 'general' | 'security';
  onClose: () => void;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  initialTab = 'general',
  onClose,
}) => {
  const {
    session,
    updateMyProfile,
    pushToast,
    notificationsEnabled,
    notificationPermission,
    notificationSupported,
    setNotificationsEnabled,
    sendTestNotification,
  } = useChat();
  const { accent, setAccentPreset, setCustomAccentHex, fontSize, setFontSize } = useTheme();
  const { t } = useI18n();
  const { isInstalled, isInstallable, isIOS } = usePWAInstall();
  const desktopPlatform = useMemo(() => detectDesktopPlatform(), []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'security'>(initialTab);
  const [displayName, setDisplayName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingNotify, setTogglingNotify] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !session) return;
    setActiveTab(initialTab);
    setDisplayName(session.displayName || formatMatrixLocalpart(session.userId));
    setSelectedFile(null);
    setRemoveAvatar(false);
    setUploadProgress(null);
    setError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [open, session, initialTab]);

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

  const initialDisplayName = session.displayName || formatMatrixLocalpart(session.userId);
  const trimmedDisplayName = displayName.trim();
  const hasNameChanges =
    trimmedDisplayName.length > 0 && trimmedDisplayName !== initialDisplayName.trim();
  const hasAvatarChanges = Boolean(selectedFile || (removeAvatar && session.avatarMxcUrl));
  const hasAnyChanges = hasNameChanges || hasAvatarChanges;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyChanges) return;
    setError(null);
    setSaving(true);
    setUploadProgress(selectedFile ? 1 : null);

    try {
      await updateMyProfile({
        displayName: hasNameChanges ? trimmedDisplayName : undefined,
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

  const isNotificationActive =
    notificationSupported && notificationPermission === 'granted' && notificationsEnabled;

  const handleToggleNotifications = () => {
    if (!notificationSupported || togglingNotify) return;
    const nextEnabled = !isNotificationActive;
    setTogglingNotify(true);

    // Invoke permission request synchronously inside the click handler for macOS Safari compatibility
    void setNotificationsEnabled(nextEnabled)
      .then((perm) => {
        if (!nextEnabled) {
          pushToast('info', t.notifications.disabledToast);
        } else if (perm === 'granted') {
          pushToast('success', t.notifications.enabledToast);
        } else {
          pushToast('error', t.notifications.deniedToast);
        }
      })
      .finally(() => {
        setTogglingNotify(false);
      });
  };

  const handleTestNotification = () => {
    const ok = sendTestNotification();
    if (ok) {
      pushToast('success', t.notifications.testSentToast);
    } else {
      pushToast('error', t.notifications.testFailedToast);
    }
  };

  const osPermissionHint =
    desktopPlatform === 'mac'
      ? t.notifications.macOsHint
      : desktopPlatform === 'windows'
        ? t.notifications.windowsOsHint
        : t.notifications.genericOsHint;

  const currentUsername = trimmedDisplayName || initialDisplayName;
  const hasCurrentAvatar = Boolean(!removeAvatar && (previewUrl || session.avatarMxcUrl));
  const activeFontOption =
    FONT_SIZE_OPTIONS.find((item) => item.id === fontSize) || FONT_SIZE_OPTIONS[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.profile.title}
      className="animate-apple-backdrop fixed inset-0 z-50 bg-slate-950/45 dark:bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="animate-apple-modal w-full max-w-3xl max-h-[92dvh] sm:max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] bg-white/95 dark:bg-[#131922]/95 backdrop-blur-2xl border-t sm:border border-slate-200/80 dark:border-white/[0.1] shadow-[0_24px_80px_-16px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_90px_-16px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden my-0 sm:my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + Tabs */}
        <div className="px-4 sm:px-6 pt-3 sm:pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 space-y-3 shrink-0">
          <div className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-300/80 dark:bg-slate-700" />
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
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
              className="h-9 w-9 sm:h-8 sm:w-8 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/80">
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`flex-1 sm:flex-initial h-9 sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'general'
                  ? 'bg-white dark:bg-[#19222E] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.profile.tabGeneral}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex-1 sm:flex-initial h-9 sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'security'
                  ? 'bg-white dark:bg-[#19222E] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.profile.tabSecurity}</span>
            </button>
          </div>
        </div>

        {activeTab === 'security' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6">
            <SecurityDevicesPanel />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Two-column body: Left = Basic Info, Right = Preferences */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-6 items-start">
              {/* Left Column: Basic Profile Info & Account Identity */}
              <div className="space-y-5">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.profile.basicInfoSection}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.profile.basicInfoHint}
                  </p>
                </div>

                {/* Avatar Editor */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.profile.avatarLabel}
                  </div>
                  <div className="flex items-center gap-4">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={currentUsername}
                        className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <Avatar
                        id={session.userId}
                        label={currentUsername}
                        mxcUrl={removeAvatar ? undefined : session.avatarMxcUrl}
                        size="xl"
                      />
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
                        <span>
                          {interpolate(t.profile.uploadingAvatar, { progress: uploadProgress })}
                        </span>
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

                {/* Nickname (Editable, Case-sensitive, Apple focus-enlarge) */}
                <AppleInput
                  id="profile-displayname-input"
                  type="text"
                  label={t.profile.displayNameLabel}
                  hint={
                    <span className="inline-flex items-center gap-1">
                      <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{t.profile.nicknameHint}</span>
                    </span>
                  }
                  maxLength={64}
                  disabled={saving}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.profile.displayNamePlaceholder}
                />

                {/* Account Identity Metadata */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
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
              </div>

              {/* Right Column: Interface Preferences */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3.5">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.profile.preferencesSection}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.profile.preferencesHint}
                  </p>
                </div>

                {/* Language */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t.locale.label}
                  </span>
                  <LocaleToggle />
                </div>

                {/* Theme Appearance */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t.theme.label}
                  </span>
                  <ThemeToggle />
                </div>

                {/* Accent Color */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t.theme.accentLabel}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {accent.preset === 'custom'
                        ? accent.customHex
                        : ACCENT_PRESETS.find((p) => p.id === accent.preset)?.hex}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {ACCENT_PRESETS.map((preset) => {
                      const active = accent.preset === preset.id;
                      const label =
                        preset.id === 'teal'
                          ? t.theme.accentTeal
                          : preset.id === 'cobalt'
                            ? t.theme.accentCobalt
                            : t.theme.accentAmber;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAccentPreset(preset.id)}
                          aria-pressed={active}
                          className={`h-9 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            active
                              ? 'border-teal-600 dark:border-teal-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'border-slate-200/90 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0 flex items-center justify-center border border-black/10 dark:border-white/15"
                            style={{ backgroundColor: preset.hex }}
                          >
                            {active && (
                              <Check className="h-2.5 w-2.5 text-white" aria-hidden="true" />
                            )}
                          </span>
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}

                    <label
                      className={`relative h-9 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        accent.preset === 'custom'
                          ? 'border-teal-600 dark:border-teal-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'border-slate-200/90 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="color"
                        aria-label={t.theme.accentCustom}
                        value={accent.customHex}
                        onChange={(e) => setCustomAccentHex(e.target.value)}
                        className="sr-only"
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0 flex items-center justify-center border border-black/15 dark:border-white/20"
                        style={{
                          background:
                            accent.preset === 'custom'
                              ? accent.customHex
                              : 'conic-gradient(from 0deg, #0F766E, #2563EB, #9333EA, #E11D48, #D97706, #0F766E)',
                        }}
                      >
                        {accent.preset === 'custom' && (
                          <Pipette className="h-2 w-2 text-white" aria-hidden="true" />
                        )}
                      </span>
                      <span className="truncate">{t.theme.accentCustom}</span>
                    </label>
                  </div>
                </div>

                {/* Font Size Selector */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t.theme.fontSizeLabel}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activeFontOption.chatPx}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t.theme.fontSizeLabel}>
                    {FONT_SIZE_OPTIONS.map((opt) => {
                      const active = fontSize === opt.id;
                      const label =
                        opt.id === 'sm'
                          ? t.theme.fontSizeSmall
                          : opt.id === 'md'
                            ? t.theme.fontSizeDefault
                            : opt.id === 'lg'
                              ? t.theme.fontSizeLarge
                              : t.theme.fontSizeXLarge;
                      const previewSizeClass =
                        opt.id === 'sm'
                          ? 'text-[11px]'
                          : opt.id === 'md'
                            ? 'text-[12.5px]'
                            : opt.id === 'lg'
                              ? 'text-[14px]'
                              : 'text-[15.5px]';

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFontSize(opt.id)}
                          aria-pressed={active}
                          className={`h-9 px-2 rounded-lg border font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                            active
                              ? 'border-teal-600 dark:border-teal-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'border-slate-200/90 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className={`${previewSizeClass} leading-none`}>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Browser Notifications Toggle (Windows & macOS compatible) */}
                <div className="space-y-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2">
                      <div
                        className={`mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isNotificationActive
                            ? 'bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300'
                            : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isNotificationActive ? (
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {t.notifications.label}
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {!notificationSupported
                            ? t.notifications.unsupportedStatus
                            : notificationPermission === 'denied'
                              ? t.notifications.deniedStatus
                              : isNotificationActive
                                ? t.notifications.enabledStatus
                                : t.notifications.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isNotificationActive}
                      aria-label={t.notifications.label}
                      disabled={!notificationSupported || togglingNotify}
                      onClick={handleToggleNotifications}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-45 ${
                        isNotificationActive
                          ? 'bg-teal-600 dark:bg-teal-500'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                          isNotificationActive ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {notificationSupported && notificationPermission === 'denied' && (
                    <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 rounded-lg px-2.5 py-2">
                      {osPermissionHint}
                    </p>
                  )}

                  {isNotificationActive && (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={handleTestNotification}
                        className="h-7 px-2.5 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        {t.notifications.testButton}
                      </button>
                    </div>
                  )}
                </div>

                {/* Desktop App / PWA Install */}
                <div className="space-y-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2">
                      <div className="mt-0.5 h-7 w-7 rounded-lg bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {t.pwa.sectionTitle}
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {isInstalled
                            ? t.pwa.installedStatus
                            : isInstallable || isIOS
                              ? t.pwa.sectionDesc
                              : t.pwa.browserHint}
                        </p>
                      </div>
                    </div>
                  </div>
                  {(isInstallable || isIOS) && !isInstalled && (
                    <div className="flex justify-end">
                      <PWAInstallButton variant="full" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || !hasAnyChanges}
              className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{saving ? t.profile.saving : t.profile.saveButton}</span>
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
