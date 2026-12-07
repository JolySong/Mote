import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { ChatMessage } from '../../types';
import { interpolate, useI18n } from '../../i18n';

interface RoomSearchBarProps {
  messages: ChatMessage[];
  onSelectMatch: (messageId: string | null) => void;
  onClose: () => void;
}

export const RoomSearchBar: React.FC<RoomSearchBarProps> = ({
  messages,
  onSelectMatch,
  onClose,
}) => {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: string[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.type === 'redacted' || m.type === 'encrypted') continue;
      const hay = `${m.body || ''} ${m.filename || ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push(m.id);
      }
    }
    return results;
  }, [messages, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (matches.length === 0) {
      onSelectMatch(null);
      return;
    }
    const clampedIdx = Math.min(activeIndex, matches.length - 1);
    onSelectMatch(matches[clampedIdx] || null);
  }, [matches, activeIndex, onSelectMatch]);

  const handleNext = () => {
    if (matches.length === 0) return;
    // Matches are ordered newest -> oldest; "Prev" goes older (+1), "Next" goes newer (-1)
    setActiveIndex((prev) => (prev - 1 + matches.length) % matches.length);
  };

  const handlePrev = () => {
    if (matches.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % matches.length);
  };

  return (
    <div className="px-2.5 sm:px-4 lg:px-6 py-2 bg-white/95 dark:bg-[#131922]/95 border-b border-slate-200/80 dark:border-slate-800/90 flex items-center gap-2 shrink-0">
      <div className="relative flex-1 min-w-0 max-w-md">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) {
                handleNext();
              } else {
                handlePrev();
              }
            }
          }}
          placeholder={t.chat.searchPlaceholder}
          className="w-full h-10 sm:h-8 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8.5 pr-3 text-[16px] sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
        />
      </div>

      {query.trim().length > 0 && (
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {matches.length > 0
            ? interpolate(t.chat.searchMatchCount, {
                current: Math.min(activeIndex, matches.length - 1) + 1,
                total: matches.length,
              })
            : t.chat.searchNoResults}
        </span>
      )}

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={matches.length === 0}
          onClick={handlePrev}
          title={t.chat.searchPrev}
          aria-label={t.chat.searchPrev}
          className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center transition-colors"
        >
          <ChevronUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={matches.length === 0}
          onClick={handleNext}
          title={t.chat.searchNext}
          aria-label={t.chat.searchNext}
          className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center transition-colors"
        >
          <ChevronDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title={t.common.close}
          aria-label={t.common.close}
          className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
        >
          <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
