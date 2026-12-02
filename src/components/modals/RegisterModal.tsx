import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DEFAULT_HOMESERVER,
  MatrixApiError,
  discoverHomeserver,
  probeRegistrationFlows,
} from '../../api/matrix';
import { useChat } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import type { RegistrationProbeResult } from '../../types';

const MATRIX_LOCALPART_REGEX = /^[a-z0-9._=\-/]+$/;

interface RegisterModalProps {
  open: boolean;
  initialHomeserver: string;
  onClose: () => void;
  onHomeserverSync?: (server: string) => void;
}

function extractDomainLabel(input: string): string {
  const cleaned = input.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return cleaned || DEFAULT_HOMESERVER;
}

export const RegisterModal: React.FC<RegisterModalProps> = ({
  open,
  initialHomeserver,
  onClose,
  onHomeserverSync,
}) => {
  const { registerAndSignIn } = useChat();
  const { t } = useI18n();

  const [serverInput, setServerInput] = useState(initialHomeserver || DEFAULT_HOMESERVER);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');

  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<RegistrationProbeResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setServerInput(initialHomeserver.trim() || DEFAULT_HOMESERVER);
      setErrorMessage(null);
      setProbeResult(null);
    }
  }, [open, initialHomeserver]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  // Auto-probe registration capabilities when modal opens
  useEffect(() => {
    if (!open) return;
    const target = (initialHomeserver.trim() || DEFAULT_HOMESERVER).trim();
    if (!target) return;

    let cancelled = false;
    setProbing(true);

    (async () => {
      try {
        const discovered = await discoverHomeserver(target);
        const result = await probeRegistrationFlows(discovered.baseUrl);
        if (!cancelled) {
          setProbeResult(result);
        }
      } catch {
        // Silent fallback on auto-probe; user can still submit or click probe manually
      } finally {
        if (!cancelled) {
          setProbing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, initialHomeserver]);

  if (!open) return null;

  const handleManualProbe = async () => {
    setErrorMessage(null);
    if (!serverInput.trim()) {
      setErrorMessage(t.auth.errorEmptyServer);
      return;
    }
    setProbing(true);
    setProbeResult(null);
    try {
      const discovered = await discoverHomeserver(serverInput);
      const result = await probeRegistrationFlows(discovered.baseUrl);
      setProbeResult(result);
    } catch (err) {
      if (err instanceof TypeError) {
        setErrorMessage(t.auth.errorCorsOrNetwork);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t.auth.errorCorsOrNetwork);
      }
    } finally {
      setProbing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedServer = serverInput.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (!trimmedServer) {
      setErrorMessage(t.auth.errorEmptyServer);
      return;
    }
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

    setSubmitting(true);
    try {
      onHomeserverSync?.(trimmedServer);
      await registerAndSignIn(trimmedServer, {
        username: cleanUsername,
        password,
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

  const serverDomainPreview = extractDomainLabel(serverInput);
  const tokenRequired = Boolean(probeResult?.requiresToken);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.register.title}
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-7 space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {t.register.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.register.subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 -mr-1 -mt-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Homeserver Input + Probe */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-homeserver-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.register.homeserverLabel}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Server
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="register-homeserver-input"
                  type="text"
                  value={serverInput}
                  onChange={(e) => {
                    setServerInput(e.target.value);
                    setProbeResult(null);
                  }}
                  placeholder={DEFAULT_HOMESERVER}
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
              <button
                type="button"
                onClick={handleManualProbe}
                disabled={probing || submitting}
                className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {probing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{probing ? t.auth.discovering : t.auth.discoverButton}</span>
              </button>
            </div>

            {probeResult && (
              <div
                className={`mt-1.5 rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                  !probeResult.enabled
                    ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-200'
                    : probeResult.requiresToken
                      ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                      : 'border-teal-200/80 dark:border-teal-800/60 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
                }`}
              >
                {probeResult.enabled ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {!probeResult.enabled
                    ? probeResult.reason || t.register.probeStatusDisabled
                    : probeResult.requiresToken
                      ? t.register.probeStatusTokenRequired
                      : t.register.probeStatusOpen}
                </span>
              </div>
            )}
          </div>

          {/* Username + Live Matrix ID Preview */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-username-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
              className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {username.trim() && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>{t.register.matrixIdPreview}:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                  @{username.trim().toLowerCase()}:{serverDomainPreview}
                </span>
              </div>
            )}
          </div>

          {/* Password & Confirm Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="register-password-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
                className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-confirm-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
                className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          {/* Registration Token */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-token-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.register.tokenLabel}{' '}
              <span
                className={
                  tokenRequired
                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                    : 'text-slate-400 dark:text-slate-500 font-normal'
                }
              >
                {tokenRequired
                  ? t.register.tokenRequiredSuffix
                  : t.register.tokenOptionalSuffix}
              </span>
            </label>
            <div className="relative">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="register-token-input"
                type="text"
                autoComplete="off"
                value={registrationToken}
                onChange={(e) => setRegistrationToken(e.target.value)}
                placeholder={t.register.tokenPlaceholder}
                className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.register.tokenHint}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || probeResult?.enabled === false}
              className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? t.register.submitting : t.register.submitButton}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
