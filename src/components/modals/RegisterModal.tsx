import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, Loader2, X } from 'lucide-react';
import {
  DEFAULT_HOMESERVER,
  MatrixApiError,
  discoverHomeserver,
  probeRegistrationFlows,
} from '../../api/matrix';
import { useChat } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import type { RegistrationProbeResult } from '../../types';
import { BrandIcon } from '../common/BrandIcon';

const MATRIX_LOCALPART_REGEX = /^[a-z0-9._=\-/]+$/;

interface RegisterModalProps {
  open: boolean;
  onClose: () => void;
  onSwitchToLogin?: () => void;
}

export const RegisterModal: React.FC<RegisterModalProps> = ({
  open,
  onClose,
  onSwitchToLogin,
}) => {
  const { registerAndSignIn } = useChat();
  const { t } = useI18n();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');

  const [probeResult, setProbeResult] = useState<RegistrationProbeResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      setProbeResult(null);
    }
  }, [open]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  // Silently check if the default server requires a registration token
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      try {
        const discovered = await discoverHomeserver(DEFAULT_HOMESERVER);
        const result = await probeRegistrationFlows(discovered.baseUrl);
        if (!cancelled) {
          setProbeResult(result);
        }
      } catch {
        // Silent background probe; submit handles any server errors directly
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const rawUsername = username.trim();
    const cleanUsername = rawUsername.toLowerCase();

    if (!cleanUsername) {
      setErrorMessage(t.register.errorEmptyUsername);
      return;
    }
    if (!MATRIX_LOCALPART_REGEX.test(cleanUsername)) {
      setErrorMessage(t.register.errorInvalidUsername);
      return;
    }
    if (password.length < 6) {
      setErrorMessage(t.register.errorPasswordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t.register.errorPasswordMismatch);
      return;
    }
    if (probeResult?.requiresToken && !registrationToken.trim()) {
      setErrorMessage(t.register.errorTokenRequired);
      return;
    }

    const initialDisplayName =
      displayName.trim() || (rawUsername !== cleanUsername ? rawUsername : undefined);

    setSubmitting(true);
    try {
      await registerAndSignIn(DEFAULT_HOMESERVER, {
        username: cleanUsername,
        password,
        displayName: initialDisplayName,
        registrationToken: registrationToken.trim() || undefined,
      });
      onClose();
    } catch (err) {
      if (err instanceof MatrixApiError) {
        if (err.errcode === 'REGISTRATION_TOKEN_REQUIRED') {
          setProbeResult((prev) =>
            prev
              ? { ...prev, requiresToken: true, supportsToken: true }
              : {
                  enabled: true,
                  requiresToken: true,
                  supportsToken: true,
                  supportsDummy: false,
                  stages: [['m.login.registration_token']],
                },
          );
          setErrorMessage(t.register.errorTokenRequired);
        } else if (err.errcode === 'UNSUPPORTED_UIAA_FLOW') {
          setErrorMessage(
            interpolate(t.register.errorUnsupportedFlow, { stages: err.message }),
          );
        } else {
          setErrorMessage(err.errcode ? `${err.message} (${err.errcode})` : err.message);
        }
      } else if (err instanceof TypeError) {
        setErrorMessage(t.auth.errorCorsOrNetwork);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t.auth.errorCorsOrNetwork);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const tokenRequired = Boolean(probeResult?.requiresToken);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.register.title}
      className="fixed inset-0 z-50 bg-slate-950/25 dark:bg-black/55 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="relative w-full max-w-[400px] rounded-[28px] bg-white/90 dark:bg-[#141A22]/90 backdrop-blur-2xl border border-white/70 dark:border-white/10 shadow-[0_24px_80px_-16px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_80px_-16px_rgba(0,0,0,0.65)] p-7 sm:p-8 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label={t.common.close}
          className="absolute right-5 top-5 h-8 w-8 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Centered Apple-style Header */}
        <div className="flex flex-col items-center text-center space-y-3 mb-7">
          <BrandIcon size="md" />
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
              {t.register.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.register.subtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="register-username-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
            >
              {t.register.usernameLabel}
            </label>
            <input
              id="register-username-input"
              type="text"
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t.register.usernamePlaceholder}
              className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="register-displayname-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
            >
              {t.register.displayNameLabel}
            </label>
            <input
              id="register-displayname-input"
              type="text"
              maxLength={64}
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.register.displayNamePlaceholder}
              className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="register-password-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
            >
              {t.register.passwordLabel}
            </label>
            <input
              id="register-password-input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.register.passwordPlaceholder}
              className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="register-confirm-password"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
            >
              {t.register.confirmPasswordLabel}
            </label>
            <input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t.register.confirmPasswordPlaceholder}
              className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
            />
          </div>

          {/* Show Registration Token field only when required by the server */}
          {tokenRequired && (
            <div className="space-y-1.5">
              <label
                htmlFor="register-token-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
              >
                {t.register.tokenLabel}
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="register-token-input"
                  type="text"
                  autoComplete="off"
                  value={registrationToken}
                  onChange={(e) => setRegistrationToken(e.target.value)}
                  placeholder={t.register.tokenPlaceholder}
                  className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] pl-10 pr-4 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
                />
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50/90 dark:bg-rose-950/45 border border-rose-200/80 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || probeResult?.enabled === false}
            className="w-full h-11 mt-1 rounded-2xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-all disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? t.register.submitting : t.register.submitButton}</span>
          </button>
        </form>

        {onSwitchToLogin && (
          <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
            <span>{t.auth.switchToLogin} </span>
            <button
              type="button"
              disabled={submitting}
              onClick={onSwitchToLogin}
              className="font-medium text-teal-700 dark:text-teal-300 hover:underline"
            >
              {t.auth.switchToLoginAction}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
