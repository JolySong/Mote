import React from 'react';
import { UploadCloud } from 'lucide-react';
import { useI18n } from '../../i18n';

interface DropOverlayProps {
  visible: boolean;
}

export const DropOverlay: React.FC<DropOverlayProps> = ({ visible }) => {
  const { t } = useI18n();
  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-teal-600 dark:border-teal-400 bg-white/90 dark:bg-[#0B0F14]/90 backdrop-blur-xs flex items-center justify-center p-6">
      <div className="text-center space-y-2.5 max-w-md">
        <div className="mx-auto h-12 w-12 rounded-xl bg-teal-600/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300 flex items-center justify-center">
          <UploadCloud className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="text-base font-bold text-slate-900 dark:text-slate-50">
          {t.composer.dropTitle}
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.composer.dropSubtitle}</p>
        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {t.composer.dropLimitHint}
        </p>
      </div>
    </div>
  );
};
