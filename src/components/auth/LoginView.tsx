import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, X } from 'lucide-react';
import { DEFAULT_HOMESERVER, MatrixApiError } from '../../api/matrix';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { ThemeToggle } from '../common/ThemeToggle';
import { LocaleToggle } from '../common/LocaleToggle';
import { BrandIcon } from '../common/BrandIcon';
import { AppleInput } from '../common/AppleInput';
import { RegisterModal } from '../modals/RegisterModal';

type ActiveAuthModal = null | 'login' | 'register';

export const LoginView: React.FC = () => {
  const { signInWithPassword } = useChat();
  const { t } = useI18n();

  const [activeModal, setActiveModal] = useState<ActiveAuthModal>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginOpen = activeModal === 'login';
  const registerOpen = activeModal === 'register';

  useEffect(() => {
    if (!loginOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loginOpen, submitting]);

  const openLoginModal = () => {
    setErrorMessage(null);
    setActiveModal('login');
  };

  const openRegisterModal = () => {
    setErrorMessage(null);
    setActiveModal('register');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage(t.auth.errorEmptyCredentials);
      return;
    }

    setSubmitting(true);
    try {
      await signInWithPassword(DEFAULT_HOMESERVER, username.trim(), password);
      setActiveModal(null);
    } catch (err) {
      if (err instanceof MatrixApiError) {
        setErrorMessage(err.errcode ? `${err.message} (${err.errcode})` : err.message);
      } else if (err instanceof TypeError) {
        setErrorMessage(t.auth.errorCorsOrNetwork);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t.auth.errorCorsOrNetwork);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-dvh h-dvh overflow-y-auto bg-[#FBFBFD] text-slate-950 dark:bg-[#080B10] dark:text-slate-100 flex flex-col justify-between selection:bg-teal-600/15">
      {/* Subtle Ambient Luminance */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 h-[min(70vw,540px)] w-[min(70vw,540px)] rounded-full bg-teal-500/[0.06] dark:bg-teal-400/[0.07] blur-[110px]" />
      </div>

      {/* Minimalist Adaptive Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 lg:px-10 pt-[env(safe-area-inset-top)] shrink-0">
        <div className="h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandIcon size="sm" />
            <span className="text-[14.5px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t.common.appName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LocaleToggle />
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      {/* Ultra-Minimalist Centered Hero — Adapts seamlessly from mobile to ultrawide */}
      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-6 sm:px-10 py-6 sm:py-10 flex flex-col items-center justify-center text-center">
        <div className="w-full flex flex-col items-center gap-[clamp(1.5rem,3.6vh,2.5rem)]">
          {/* Emblem */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 rounded-full bg-teal-500/14 dark:bg-teal-400/12 blur-2xl"
            />
            <div className="relative drop-shadow-[0_10px_24px_rgba(15,23,42,0.08)] dark:drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
              <BrandIcon size="lg" />
            </div>
          </div>

          {/* Headline & Subtitle */}
          <div className="space-y-[clamp(0.75rem,2vh,1.25rem)] max-w-2xl">
            <h1 className="text-[clamp(2rem,5.2vw,3.625rem)] font-semibold tracking-[-0.036em] leading-[1.08] text-slate-950 dark:text-white [text-wrap:balance]">
              {t.auth.landingHeadline}
            </h1>
            <p className="text-[clamp(0.9375rem,1.45vw,1.125rem)] text-slate-500 dark:text-slate-400 leading-[1.65] max-w-[33rem] mx-auto [text-wrap:balance]">
              {t.auth.landingSubtitle}
            </p>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="w-full max-w-[300px] sm:max-w-none sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={openLoginModal}
              className="group w-full sm:w-auto min-w-[152px] h-12 px-7 rounded-full bg-teal-700 hover:bg-teal-800 active:scale-[0.98] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[15px] font-medium transition-all duration-200 inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_10px_24px_-10px_rgba(15,118,110,0.55)] dark:shadow-[0_12px_28px_-10px_rgba(20,184,166,0.35)]"
            >
              <span>{t.auth.loginButton}</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={openRegisterModal}
              className="w-full sm:w-auto min-w-[152px] h-12 px-7 rounded-full border border-slate-200/90 dark:border-white/[0.12] bg-white/80 hover:bg-white active:scale-[0.98] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] text-slate-800 dark:text-slate-100 text-[15px] font-medium transition-all duration-200 whitespace-nowrap"
            >
              {t.auth.registerButton}
            </button>
          </div>
        </div>
      </main>

      {/* Quiet Unboxed Footer Metadata */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] text-slate-400 dark:text-slate-500">
          <span>{t.auth.featureSyncTitle}</span>
          <span aria-hidden="true">·</span>
          <span>{t.auth.featureE2eeTitle}</span>
          <span aria-hidden="true">·</span>
          <span>{t.auth.featureAssistantTitle}</span>
        </div>
      </footer>

      {/* Apple-Style Frosted-Glass Login Modal */}
      {loginOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.auth.modalLoginTitle}
          className="animate-apple-backdrop fixed inset-0 z-50 bg-slate-950/28 dark:bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto"
          onClick={() => {
            if (!submitting) setActiveModal(null);
          }}
        >
          <div
            className="animate-apple-modal relative w-full max-w-none sm:max-w-[408px] max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[30px] bg-white/95 dark:bg-[#131922]/95 backdrop-blur-2xl border-t sm:border border-white/80 dark:border-white/[0.1] shadow-[0_28px_90px_-18px_rgba(15,23,42,0.28)] dark:shadow-[0_32px_96px_-18px_rgba(0,0,0,0.72)] px-6 pt-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:p-9 my-0 sm:my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300/80 dark:bg-slate-700" />
            <button
              type="button"
              disabled={submitting}
              onClick={() => setActiveModal(null)}
              aria-label={t.common.close}
              className="absolute right-4 top-4 sm:right-5 sm:top-5 h-9 w-9 sm:h-8 sm:w-8 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex flex-col items-center text-center space-y-3 mb-7">
              <BrandIcon size="md" />
              <div className="space-y-1">
                <h2 className="text-[21px] font-semibold tracking-tight text-slate-950 dark:text-white">
                  {t.auth.modalLoginTitle}
                </h2>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {t.auth.modalLoginSubtitle}
                </p>
              </div>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <AppleInput
                id="login-username-input"
                type="text"
                label={t.auth.usernameLabel}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t.auth.usernamePlaceholder}
              />

              <AppleInput
                id="login-password-input"
                type="password"
                label={t.auth.passwordLabel}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.auth.passwordPlaceholder}
              />

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50/90 dark:bg-rose-950/45 border border-rose-200/80 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 mt-2 rounded-[15px] bg-teal-700 hover:bg-teal-800 active:scale-[0.985] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[15px] font-medium transition-all duration-200 disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? t.auth.signingIn : t.auth.loginButton}</span>
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
              <span>{t.auth.switchToRegister} </span>
              <button
                type="button"
                disabled={submitting}
                onClick={openRegisterModal}
                className="font-medium text-teal-700 dark:text-teal-300 hover:underline"
              >
                {t.auth.switchToRegisterAction}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Apple-Style Frosted-Glass Register Modal */}
      <RegisterModal
        open={registerOpen}
        onClose={() => setActiveModal(null)}
        onSwitchToLogin={openLoginModal}
      />
    </div>
  );
};
