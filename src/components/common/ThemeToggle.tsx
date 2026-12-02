import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../store/themeStore';
import { useI18n } from '../../i18n';
import type { ThemeMode } from '../../types';

interface ThemeToggleProps {
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false }) => {
  const { mode, setMode } = useTheme();
  const { t } = useI18n();

  const options: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
    { value: 'system', label: t.theme.system, icon: <Monitor className="h-3.5 w-3.5" /> },
    { value: 'light', label: t.theme.light, icon: <Sun className="h-3.5 w-3.5" /> },
    { value: 'dark', label: t.theme.dark, icon: <Moon className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      role="group"
      aria-label={t.theme.label}
      className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 dark:bg-slate-800/80 dark:border-slate-700/70"
    >
      {options.map((opt) => {
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            onClick={() => setMode(opt.value)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
              compact ? 'h-8 w-8' : 'px-2.5 py-1.5'
            } ${
              active
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {opt.icon}
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
};
