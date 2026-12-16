import React, { Suspense, lazy, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './store/themeStore';
import { ChatProvider, useChat } from './store/chatStore';
import { I18nProvider, useI18n } from './i18n';
import { UpdatePromptBanner } from './components/common/UpdatePromptBanner';

const LoginView = lazy(() =>
  import('./components/auth/LoginView').then((m) => ({ default: m.LoginView })),
);
const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })),
);

const FullscreenLoader: React.FC<{ label?: string }> = ({ label }) => (
  <div className="h-dvh w-screen bg-[#F6F7F9] dark:bg-[#0B0F14] flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-3 text-center">
      <Loader2
        className="h-6 w-6 animate-spin text-teal-700 dark:text-teal-400"
        aria-hidden="true"
      />
      {label && (
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>
      )}
    </div>
  </div>
);

const AppRouter: React.FC = () => {
  const { session, isRestoringSession } = useChat();
  const { t } = useI18n();

  if (isRestoringSession) {
    return <FullscreenLoader label={t.auth.sessionRestoring} />;
  }

  return (
    <Suspense fallback={<FullscreenLoader />}>
      {session ? <AppShell /> : <LoginView />}
    </Suspense>
  );
};

export default function App() {
  useEffect(() => {
    const handleGlobalContextMenu = (event: MouseEvent) => {
      if (!event.defaultPrevented) {
        window.dispatchEvent(new CustomEvent('cw:close-message-menus'));
      }
      event.preventDefault();
    };

    document.addEventListener('contextmenu', handleGlobalContextMenu);
    return () => {
      document.removeEventListener('contextmenu', handleGlobalContextMenu);
    };
  }, []);

  return (
    <ThemeProvider>
      <I18nProvider>
        <ChatProvider>
          <AppRouter />
          <UpdatePromptBanner />
        </ChatProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
