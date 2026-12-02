import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Paperclip,
  RefreshCw,
  Server,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { DEFAULT_HOMESERVER, discoverHomeserver, MatrixApiError } from '../../api/matrix';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import type { DiscoveredServerInfo } from '../../types';
import { ThemeToggle } from '../common/ThemeToggle';
import { LocaleToggle } from '../common/LocaleToggle';
import { BrandIcon } from '../common/BrandIcon';
import { RegisterModal } from '../modals/RegisterModal';

type AuthMode = 'password' | 'token';

export const LoginView: React.FC = () => {
  const { signInWithPassword, signInWithToken } = useChat();
  const { t } = useI18n();

  const [serverInput, setServerInput] = useState(DEFAULT_HOMESERVER);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredServerInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDiscover = async () => {
    setErrorMessage(null);
    if (!serverInput.trim()) {
      setErrorMessage(t.auth.errorEmptyServer);
      return;
    }
    setDiscovering(true);
    setDiscovered(null);
    try {
      const info = await discoverHomeserver(serverInput);
      setDiscovered(info);
    } catch (err) {
      if (err instanceof TypeError) {
        setErrorMessage(t.auth.errorCorsOrNetwork);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t.auth.errorCorsOrNetwork);
      }
    } finally {
      setDiscovering(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!serverInput.trim()) {
      setErrorMessage(t.auth.errorEmptyServer);
      return;
    }

    if (authMode === 'password' && (!username.trim() || !password)) {
      setErrorMessage(t.auth.errorEmptyCredentials);
      return;
    }

    if (authMode === 'token' && !accessToken.trim()) {
      setErrorMessage(t.auth.errorEmptyToken);
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === 'password') {
        await signInWithPassword(serverInput, username, password);
      } else {
        await signInWithToken(serverInput, accessToken);
      }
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
    <div className="min-h-dvh h-dvh overflow-y-auto bg-[#F6F7F9] text-slate-900 dark:bg-[#0B0F14] dark:text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <BrandIcon size="sm" />
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {t.common.appName}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <LocaleToggle />
          <ThemeToggle compact />
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Protocol Overview Column */}
        <section className="lg:col-span-6 space-y-8">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight [text-wrap:balance]">
              {t.auth.protocolNoticeTitle}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              {t.auth.protocolNoticeBody}
            </p>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="py-5 flex items-start gap-4">
              <div className="mt-0.5 h-9 w-9 rounded-lg bg-teal-600/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300 flex items-center justify-center shrink-0">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.auth.featureSyncTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.auth.featureSyncDesc}
                </p>
              </div>
            </div>

            <div className="py-5 flex items-start gap-4">
              <div className="mt-0.5 h-9 w-9 rounded-lg bg-teal-600/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300 flex items-center justify-center shrink-0">
                <Paperclip className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.auth.featureMediaTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.auth.featureMediaDesc}
                </p>
              </div>
            </div>

            <div className="py-5 flex items-start gap-4">
              <div className="mt-0.5 h-9 w-9 rounded-lg bg-teal-600/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.auth.featureE2eeTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.auth.featureE2eeDesc}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Sign-In Card */}
        <section className="lg:col-span-6">
          <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs">
            <div className="space-y-1.5 mb-6">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {t.auth.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.auth.subtitle}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Homeserver input + .well-known probe */}
              <div className="space-y-2">
                <label
                  htmlFor="homeserver-input"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  {t.auth.homeserverLabel}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Server
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="homeserver-input"
                      type="text"
                      autoComplete="url"
                      value={serverInput}
                      onChange={(e) => {
                        setServerInput(e.target.value);
                        setDiscovered(null);
                      }}
                      placeholder={t.auth.homeserverPlaceholder}
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDiscover}
                    disabled={discovering || submitting}
                    className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
                  >
                    {discovering && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{discovering ? t.auth.discovering : t.auth.discoverButton}</span>
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.auth.homeserverHint}</p>

                {discovered && (
                  <div className="mt-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 px-3.5 py-2.5 text-xs space-y-1">
                    <div className="flex items-center gap-2 font-medium text-teal-800 dark:text-teal-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {discovered.viaWellKnown
                          ? t.auth.discoveredViaWellKnown
                          : t.auth.discoveredDirect}
                      </span>
                    </div>
                    <div className="font-mono text-slate-700 dark:text-slate-300 break-all">
                      {discovered.baseUrl}
                    </div>
                    {discovered.versions.length > 0 && (
                      <div className="text-slate-500 dark:text-slate-400">
                        {t.auth.serverVersions}:{' '}
                        <span className="font-mono tabular-nums">
                          {discovered.versions.slice(-4).join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Auth Mode Segmented Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('password');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    authMode === 'password'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {t.auth.tabPassword}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('token');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    authMode === 'token'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {t.auth.tabToken}
                </button>
              </div>

              {authMode === 'password' ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="username-input"
                      className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      {t.auth.usernameLabel}
                    </label>
                    <input
                      id="username-input"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t.auth.usernamePlaceholder}
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="password-input"
                      className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      {t.auth.passwordLabel}
                    </label>
                    <input
                      id="password-input"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.auth.passwordPlaceholder}
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="token-input"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    {t.auth.accessTokenLabel}
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="token-input"
                      type="password"
                      autoComplete="off"
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder={t.auth.accessTokenPlaceholder}
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.auth.accessTokenHint}
                  </p>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-3 text-sm text-rose-700 dark:text-rose-200 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 active:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? t.auth.signingIn : t.auth.signIn}</span>
              </button>
            </form>

            {/* Registration Trigger Footer */}
            <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t.auth.noAccountPrompt}
              </span>
              <button
                type="button"
                onClick={() => setRegisterOpen(true)}
                className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.auth.openRegisterButton}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <RegisterModal
        open={registerOpen}
        initialHomeserver={serverInput}
        onClose={() => setRegisterOpen(false)}
        onHomeserverSync={(nextServer) => {
          setServerInput(nextServer);
          setDiscovered(null);
        }}
      />
    </div>
  );
};
