import React from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { useAppVersionCheck } from '../../hooks/useAppVersionCheck';
import { useI18n } from '../../i18n';

export const UpdatePromptBanner: React.FC = () => {
  const { hasUpdate, latestVersion, isUpdating, applyUpdate, dismissUpdate } =
    useAppVersionCheck();
  const { t } = useI18n();

  if (!hasUpdate) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-apple-modal fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-5 sm:right-5 z-[120] sm:w-[340px] rounded-2xl bg-white/95 dark:bg-[#141B24]/95 backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.1] shadow-[0_18px_50px_-14px_rgba(15,23,42,0.24)] dark:shadow-[0_22px_60px_-14px_rgba(0,0,0,0.72)] p-4"
    >
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
          <RefreshCw
            className={`h-4 w-4 ${isUpdating ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-50">
              {t.update.title}
            </h3>
            <button
              type="button"
              disabled={isUpdating}
              onClick={dismissUpdate}
              aria-label={t.common.close}
              className="h-6 w-6 -mr-1 -mt-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/10 flex items-center justify-center transition-colors disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
            {t.update.description}
          </p>

          {latestVersion && (
            <div className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 truncate">
              {latestVersion}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={dismissUpdate}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11.5px] font-medium text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-45"
            >
              {t.update.laterButton}
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void applyUpdate()}
              className="h-8 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {isUpdating && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
              <span>{isUpdating ? t.update.updating : t.update.updateNowButton}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
