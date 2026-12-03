import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  NotebookPen,
  RefreshCw,
  X,
} from 'lucide-react';
import { DEFAULT_HOMESERVER, MatrixApiError } from '../../api/matrix';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { ThemeToggle } from '../common/ThemeToggle';
import { LocaleToggle } from '../common/LocaleToggle';
import { BrandIcon } from '../common/BrandIcon';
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
    <div className="min-h-dvh h-dvh overflow-y-auto bg-[#FBFBFD] text-slate-950 dark:bg-[#090C10] dark:text-slate-100 flex flex-col">
      {/* Minimalist Apple-style Top Bar */}
      <header className="sticky top-0 z-20 bg-[#FBFBFD]/80 dark:bg-[#090C10]/75 backdrop-blur-xl border-b border-slate-200/50 dark:border-white/[0.06]">
        <div className="w-full max-w-5xl mx-auto h-16 px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandIcon size="sm" />
            <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t.common.appName}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 mr-1">
              <LocaleToggle />
              <ThemeToggle compact />
            </div>

            <button
              type="button"
              onClick={openLoginModal}
              className="h-9 px-4 rounded-full text-[13px] font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              {t.auth.loginButton}
            </button>

            <button
              type="button"
              onClick={openRegisterModal}
              className="h-9 px-4 rounded-full bg-teal-700 hover:bg-teal-800 active:scale-[0.99] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[13px] font-medium transition-all whitespace-nowrap shadow-xs"
            >
              {t.auth.registerButton}
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Showcase */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-14 sm:py-20 flex flex-col items-center justify-center">
        {/* Hero */}
        <section className="relative w-full max-w-2xl mx-auto text-center space-y-6">
          <div className="relative mx-auto w-fit">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 rounded-full bg-teal-500/15 dark:bg-teal-400/12 blur-2xl"
            />
            <div className="relative drop-shadow-sm">
              <BrandIcon size="lg" />
            </div>
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.03em] leading-[1.08] text-slate-950 dark:text-white [text-wrap:balance]">
              {t.auth.landingHeadline}
            </h1>
            <p className="text-base sm:text-lg text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl mx-auto [text-wrap:balance]">
              {t.auth.landingSubtitle}
            </p>
          </div>

          {/* Mobile locale & theme controls */}
          <div className="flex sm:hidden items-center justify-center gap-2 pt-1">
            <LocaleToggle />
            <ThemeToggle compact />
          </div>
        </section>

        {/* Three Concise Feature Cards */}
        <section className="w-full max-w-4xl mx-auto mt-14 sm:mt-20 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          <div className="rounded-3xl bg-white/85 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] p-6 sm:p-7 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="h-10 w-10 rounded-2xl bg-teal-600/10 dark:bg-teal-400/12 text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <RefreshCw className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {t.auth.featureSyncTitle}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.auth.featureSyncDesc}
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white/85 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] p-6 sm:p-7 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="h-10 w-10 rounded-2xl bg-teal-600/10 dark:bg-teal-400/12 text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <ImageIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {t.auth.featureMediaTitle}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.auth.featureMediaDesc}
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white/85 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] p-6 sm:p-7 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="h-10 w-10 rounded-2xl bg-teal-600/10 dark:bg-teal-400/12 text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <NotebookPen className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {t.auth.featureAssistantTitle}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.auth.featureAssistantDesc}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Frosted-Glass Login Modal (Username & Password Only) */}
      {loginOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.auth.modalLoginTitle}
          className="fixed inset-0 z-50 bg-slate-950/25 dark:bg-black/55 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => {
            if (!submitting) setActiveModal(null);
          }}
        >
          <div
            className="relative w-full max-w-[400px] rounded-[28px] bg-white/90 dark:bg-[#141A22]/90 backdrop-blur-2xl border border-white/70 dark:border-white/10 shadow-[0_24px_80px_-16px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_80px_-16px_rgba(0,0,0,0.65)] p-7 sm:p-8 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={submitting}
              onClick={() => setActiveModal(null)}
              aria-label={t.common.close}
              className="absolute right-5 top-5 h-8 w-8 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex flex-col items-center text-center space-y-3 mb-7">
              <BrandIcon size="md" />
              <div className="space-y-1">
                <h2 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  {t.auth.modalLoginTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.auth.modalLoginSubtitle}
                </p>
              </div>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-username-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
                >
                  {t.auth.usernameLabel}
                </label>
                <input
                  id="login-username-input"
                  type="text"
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t.auth.usernamePlaceholder}
                  className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5"
                >
                  {t.auth.passwordLabel}
                </label>
                <input
                  id="login-password-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className="w-full h-11 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.06] px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-white/[0.09] focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-4 focus:ring-teal-600/12 transition-colors"
                />
              </div>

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
                className="w-full h-11 mt-1 rounded-2xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-all disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs"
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

      {/* Frosted-Glass Register Modal */}
      <RegisterModal
        open={registerOpen}
        onClose={() => setActiveModal(null)}
        onSwitchToLogin={openLoginModal}
      />
    </div>
  );
};
