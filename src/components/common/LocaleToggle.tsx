import React from 'react';
import { Languages } from 'lucide-react';
import { useI18n } from '../../i18n';

export const LocaleToggle: React.FC = () => {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.locale.label}
      className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 dark:bg-slate-800/80 dark:border-slate-700/70"
    >
      <button
        type="button"
        onClick={() => setLocale('zh-CN')}
        aria-pressed={locale === 'zh-CN'}
        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
          locale === 'zh-CN'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
      >
        <Languages className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.locale.zhCN}</span>
      </button>
      <button
        type="button"
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
        className={`inline-flex items-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
          locale === 'en'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
      >
        {t.locale.en}
      </button>
    </div>
  );
};
