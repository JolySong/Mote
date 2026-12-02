import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';

export const ConnectionBanner: React.FC = () => {
  const { syncStatus, syncError, reconnectSync } = useChat();
  const { t } = useI18n();

  if (syncStatus !== 'reconnecting' && syncStatus !== 'error') {
    return null;
  }

  const isError = syncStatus === 'error';

  return (
    <div
      role="status"
      className={`px-4 lg:px-6 py-2.5 border-b flex items-center justify-between gap-3 text-xs ${
        isError
          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200'
          : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isError ? t.sync.bannerError : t.sync.bannerReconnecting}
          {syncError ? ` (${syncError})` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={reconnectSync}
        className="px-2.5 py-1 rounded-md border border-current/25 hover:bg-black/5 dark:hover:bg-white/10 font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.sync.reconnectNow}</span>
      </button>
    </div>
  );
};
