import React, { useEffect, useMemo, useRef, useState } from 'react';
import emojiDataRaw from '@emoji-mart/data';
import {
  Clock,
  Flag,
  Heart,
  Lightbulb,
  MapPin,
  PawPrint,
  Search,
  Smile,
  Trophy,
  Utensils,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { EmojiIcon } from '../common/UnifiedEmoji';

interface EmojiMartEntry {
  id: string;
  name: string;
  keywords?: string[];
  skins: Array<{ unified: string; native: string }>;
}

interface EmojiMartCategory {
  id: string;
  emojis: string[];
}

interface EmojiMartData {
  categories: EmojiMartCategory[];
  emojis: Record<string, EmojiMartEntry>;
}

const emojiData = emojiDataRaw as unknown as EmojiMartData;

const RECENT_STORAGE_KEY = 'cw_recent_emojis_v1';
const MAX_RECENT = 24;
const DEFAULT_RECENT_IDS = [
  'grinning',
  'joy',
  'blush',
  'heart_eyes',
  'thinking_face',
  'sob',
  'sunglasses',
  'partying_face',
  '+1',
  'clap',
  'pray',
  'ok_hand',
  'heart',
  'fire',
  'tada',
  'eyes',
];

type CategoryId =
  | 'recent'
  | 'people'
  | 'nature'
  | 'foods'
  | 'activity'
  | 'places'
  | 'objects'
  | 'symbols'
  | 'flags';

function readRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENT_IDS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((id): id is string => typeof id === 'string' && Boolean(emojiData.emojis[id]));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RECENT_IDS;
}

function saveRecentId(id: string): string[] {
  const prev = readRecentIds().filter((item) => item !== id);
  const next = [id, ...prev].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({ onSelect, onClose }) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [activeCategory, setActiveCategory] = useState<CategoryId>('people');
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentIds());
  const [hoveredEmoji, setHoveredEmoji] = useState<EmojiMartEntry | null>(null);

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) {
      searchInputRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const categoryTabs: Array<{ id: CategoryId; label: string; icon: React.ReactNode }> = useMemo(
    () => [
      { id: 'recent', label: t.composer.emojiRecent, icon: <Clock className="h-3.5 w-3.5" /> },
      { id: 'people', label: t.composer.emojiPeople, icon: <Smile className="h-3.5 w-3.5" /> },
      { id: 'nature', label: t.composer.emojiNature, icon: <PawPrint className="h-3.5 w-3.5" /> },
      { id: 'foods', label: t.composer.emojiFoods, icon: <Utensils className="h-3.5 w-3.5" /> },
      { id: 'activity', label: t.composer.emojiActivity, icon: <Trophy className="h-3.5 w-3.5" /> },
      { id: 'places', label: t.composer.emojiPlaces, icon: <MapPin className="h-3.5 w-3.5" /> },
      { id: 'objects', label: t.composer.emojiObjects, icon: <Lightbulb className="h-3.5 w-3.5" /> },
      { id: 'symbols', label: t.composer.emojiSymbols, icon: <Heart className="h-3.5 w-3.5" /> },
      { id: 'flags', label: t.composer.emojiFlags, icon: <Flag className="h-3.5 w-3.5" /> },
    ],
    [t.composer],
  );

  const visibleEntries = useMemo<EmojiMartEntry[]>(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const results: EmojiMartEntry[] = [];
      for (const cat of emojiData.categories) {
        for (const id of cat.emojis) {
          const entry = emojiData.emojis[id];
          if (!entry || !entry.skins?.[0]?.native) continue;
          const matches =
            entry.id.toLowerCase().includes(q) ||
            entry.name.toLowerCase().includes(q) ||
            entry.skins[0].native.includes(q) ||
            Boolean(entry.keywords?.some((k) => k.toLowerCase().includes(q)));
          if (matches) {
            results.push(entry);
            if (results.length >= 160) return results;
          }
        }
      }
      return results;
    }

    const ids =
      activeCategory === 'recent'
        ? recentIds
        : emojiData.categories.find((c) => c.id === activeCategory)?.emojis || [];

    const entries: EmojiMartEntry[] = [];
    for (const id of ids) {
      const entry = emojiData.emojis[id];
      if (entry && entry.skins?.[0]?.native) {
        entries.push(entry);
      }
    }
    return entries;
  }, [activeCategory, query, recentIds]);

  const activeCategoryLabel =
    categoryTabs.find((c) => c.id === activeCategory)?.label || t.composer.emojiPeople;

  const handlePick = (entry: EmojiMartEntry) => {
    const native = entry.skins[0]?.native;
    if (!native) return;
    setRecentIds(saveRecentId(entry.id));
    onSelect(native);
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t.composer.emojiTrigger}
      className="mt-2 -mx-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-[#F7F7F7] dark:bg-[#111720] pb-[env(safe-area-inset-bottom)] sm:mt-0 sm:mx-0 sm:pb-0 sm:absolute sm:left-0 sm:right-auto sm:bottom-full sm:mb-2 sm:z-40 sm:w-[344px] sm:rounded-2xl sm:bg-white/95 sm:dark:bg-[#141B24]/95 sm:backdrop-blur-xl sm:border sm:border-slate-200/90 sm:dark:border-slate-700/80 sm:shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] sm:dark:shadow-[0_16px_44px_-12px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col"
    >
      {/* Search Bar */}
      <div className="px-3 pt-2.5 pb-2 sm:p-2.5 sm:pb-2 border-b border-slate-200/70 dark:border-slate-800">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.composer.emojiSearchPlaceholder}
            className="w-full h-9 sm:h-8 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#1A222E] sm:bg-slate-50 sm:dark:bg-slate-900/90 pl-8 pr-2.5 text-[16px] sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Category Tabs */}
      {!query.trim() && (
        <div className="px-2 py-1.5 border-b border-slate-200/70 dark:border-slate-800 grid grid-cols-9 gap-0.5">
          {categoryTabs.map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                aria-label={tab.label}
                aria-pressed={active}
                onClick={() => setActiveCategory(tab.id)}
                className={`h-9 sm:h-7 rounded-lg flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#1C2533] sm:bg-teal-600/15 sm:dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 shadow-2xs sm:shadow-none'
                    : 'text-slate-500 sm:text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 sm:hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800/80'
                }`}
              >
                {tab.icon}
              </button>
            );
          })}
        </div>
      )}

      {/* Emoji Grid */}
      <div className="h-[min(240px,36dvh)] sm:h-60 overflow-y-auto px-2.5 sm:px-2 py-2">
        {visibleEntries.length > 0 ? (
          <div className="grid grid-cols-7 sm:grid-cols-8 gap-1 sm:gap-0.5">
            {visibleEntries.map((entry) => {
              const native = entry.skins[0].native;
              return (
                <button
                  key={entry.id}
                  type="button"
                  title={entry.name}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHoveredEmoji(entry)}
                  onClick={() => handlePick(entry)}
                  className="h-10 sm:h-9 w-full rounded-lg hover:bg-slate-200/70 sm:hover:bg-slate-100 dark:hover:bg-slate-800/90 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 select-none"
                >
                  <EmojiIcon emoji={native} sizeClass="h-6 w-6 sm:h-5.5 sm:w-5.5" className="align-middle" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
            {t.composer.emojiEmpty}
          </div>
        )}
      </div>

      {/* Footer Preview (Desktop only to keep mobile tray compact) */}
      <div className="hidden sm:flex h-8 px-3 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        {hoveredEmoji ? (
          <>
            <EmojiIcon
              emoji={hoveredEmoji.skins[0]?.native || ''}
              sizeClass="h-4.5 w-4.5"
              className="align-middle"
            />
            <span className="truncate">{hoveredEmoji.name}</span>
          </>
        ) : (
          <span className="truncate">{activeCategoryLabel}</span>
        )}
      </div>
    </div>
  );
};
