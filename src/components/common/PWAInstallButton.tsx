import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useI18n } from '../../i18n';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useI18n();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title={t.pwa.installTitle}
        className={
          variant === 'full'
            ? 'h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap'
            : 'h-9 w-9 rounded-lg text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-600/20 dark:border-teal-400/20 flex items-center justify-center transition-colors shrink-0'
        }
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        {variant === 'full' && <span>{t.pwa.installButton}</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title={t.pwa.installIosButton}
          className={
            variant === 'full'
              ? 'h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap'
              : 'h-9 w-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0'
          }
        >
          <Share className="h-4 w-4 shrink-0" aria-hidden="true" />
          {variant === 'full' && <span>{t.pwa.installIosButton}</span>}
        </button>

        {showIOSGuide &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.pwa.iosGuideTitle}
              className="animate-apple-backdrop fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
              onClick={() => setShowIOSGuide(false)}
            >
              <div
                className="animate-apple-modal w-full max-w-none sm:max-w-sm rounded-t-[26px] sm:rounded-2xl bg-white dark:bg-[#131922] border-t sm:border border-slate-200 dark:border-slate-800 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5 shadow-xl space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-300/80 dark:bg-slate-700" />
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {t.pwa.iosGuideTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label={t.common.close}
                    className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal pl-4">
                  <li>{t.pwa.iosGuideStep1}</li>
                  <li>{t.pwa.iosGuideStep2}</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full h-10 sm:h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors"
                >
                  {t.common.close}
                </button>
              </div>
            </div>,
            document.body,
          )}
      </>
    );
  }

  return null;
};
