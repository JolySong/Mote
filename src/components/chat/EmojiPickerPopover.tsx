import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Picker from '@emoji-mart/react';
import {
  Check,
  Globe,
  Image as ImageIcon,
  Loader2,
  Search,
  Settings2,
  Smile,
  Star,
  Sticker,
  Type,
  Upload,
} from 'lucide-react';
import type { CustomEmoteItem, MatrixMediaInfo, OnlineStickerItem } from '../../types';
import { resolveAuthenticatedMediaUrl, sanitizeEmoteShortcode } from '../../api/matrix';
import { useChatActions, useCustomEmotes, useSession } from '../../store/chatStore';
import { useTheme } from '../../store/themeStore';
import { useI18n } from '../../i18n';
import {
  getAppleEmojiImageUrl,
  getAppleSpritesheetUrl,
  getBilingualEmojiData,
  getEmojiMartI18n,
} from '../../utils/bilingualEmojiData';
import { searchChineseBqbClientFallback } from '../../utils/clientOnlineStickers';
import { MxcEmoteImage } from '../common/MxcEmoteImage';
import { CustomEmoteManagerModal } from './CustomEmoteManagerModal';

type PickerTab = 'emoji' | 'custom' | 'online';
type CustomSendMode = 'sticker' | 'inline';
type OnlineSource = 'chinesebqb' | 'klipy' | 'giphy';

const TRENDING_CHIPS_ZH = ['开心', '猫猫', '熊猫', '滑稽', '比心', '摸鱼', '狗', '吃', '无语', '加油'];
const TRENDING_CHIPS_EN = ['happy', 'cat', 'thanks', 'ok', 'cry', 'love', 'dog', 'sleep'];

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onSelectInlineEmote: (shortcode: string) => void;
  onSendSticker: (sticker: {
    url?: string;
    file?: File;
    body: string;
    info?: MatrixMediaInfo;
  }) => Promise<void> | void;
  onClose: () => void;
}

interface EmojiMartSelectPayload {
  id?: string;
  native?: string;
  src?: string;
}

async function fetchOnlineStickerFile(item: OnlineStickerItem): Promise<File> {
  const fetchEndpoint = `/api/stickers/fetch?url=${encodeURIComponent(item.sourceUrl)}`;
  let blob: Blob | null = null;

  try {
    const res = await fetch(fetchEndpoint);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && contentType.startsWith('image/')) {
      blob = await res.blob();
    }
  } catch {
    // Fall through to direct CORS fetch on static-only deployments
  }

  if (!blob) {
    const directRes = await fetch(item.sourceUrl);
    if (!directRes.ok) {
      throw new Error(`HTTP ${directRes.status}`);
    }
    blob = await directRes.blob();
  }

  const mime = blob.type && blob.type.startsWith('image/') ? blob.type : item.mimeType || 'image/png';
  const ext = mime.includes('gif')
    ? 'gif'
    : mime.includes('webp')
      ? 'webp'
      : mime.includes('jpeg')
        ? 'jpg'
        : 'png';
  const safeBase = sanitizeEmoteShortcode(item.title) || 'sticker';
  return new File([blob], `${safeBase}.${ext}`, { type: mime });
}

const OnlineStickerCard: React.FC<{
  item: OnlineStickerItem;
  sending: boolean;
  collecting: boolean;
  collected: boolean;
  collectTitle: string;
  collectedTitle: string;
  onSend: () => void;
  onCollect: () => void;
}> = React.memo(
  ({
    item,
    sending,
    collecting,
    collected,
    collectTitle,
    collectedTitle,
    onSend,
    onCollect,
  }) => {
    const [useDirectSrc, setUseDirectSrc] = useState(false);
    const [imgBroken, setImgBroken] = useState(false);

    const activeSrc = useDirectSrc ? item.sourceUrl : item.previewUrl;

    return (
      <div className="group relative aspect-square rounded-xl border border-slate-200/75 dark:border-slate-800 bg-white dark:bg-[#18212E] overflow-hidden">
        <button
          type="button"
          disabled={sending}
          onClick={onSend}
          title={item.title}
          className="h-full w-full p-1.5 flex items-center justify-center hover:bg-slate-100/70 dark:hover:bg-slate-800/70 active:scale-95 transition-all disabled:opacity-60"
        >
          {imgBroken ? (
            <div className="flex flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : (
            <img
              src={activeSrc}
              alt={item.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => {
                if (!useDirectSrc && item.sourceUrl && item.sourceUrl !== item.previewUrl) {
                  setUseDirectSrc(true);
                } else {
                  setImgBroken(true);
                }
              }}
              className="max-h-full max-w-full object-contain select-none"
            />
          )}
        </button>

        {sending && (
          <div className="pointer-events-none absolute inset-0 bg-slate-950/35 flex items-center justify-center">
            <Loader2 className="h-5 w-5 text-white animate-spin" aria-hidden="true" />
          </div>
        )}

        <button
          type="button"
          disabled={collecting || collected}
          onClick={(e) => {
            e.stopPropagation();
            onCollect();
          }}
          title={collected ? collectedTitle : collectTitle}
          aria-label={collected ? collectedTitle : collectTitle}
          className={`absolute top-1 right-1 h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center transition-all shadow-xs ${
            collected
              ? 'bg-teal-600 text-white opacity-100'
              : 'bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-amber-500 dark:hover:text-amber-400 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
          }`}
        >
          {collecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : collected ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  },
);

OnlineStickerCard.displayName = 'OnlineStickerCard';

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
  onSelect,
  onSelectInlineEmote,
  onSendSticker,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const { resolvedTheme } = useTheme();
  const session = useSession();
  const customEmotes = useCustomEmotes();
  const { addCustomEmote, pushToast } = useChatActions();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<PickerTab>('emoji');
  const [customMode, setCustomMode] = useState<CustomSendMode>('sticker');
  const [customQuery, setCustomQuery] = useState('');
  const [managerOpen, setManagerOpen] = useState(false);

  // Resolved object URLs for injecting inline custom emotes into Emoji Mart's `custom` category
  const [resolvedInlineUrls, setResolvedInlineUrls] = useState<Record<string, string>>({});

  // Online search state
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineSource, setOnlineSource] = useState<OnlineSource>('chinesebqb');
  const [availableSources, setAvailableSources] = useState<OnlineSource[]>(['chinesebqb']);
  const [onlineItems, setOnlineItems] = useState<OnlineStickerItem[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState(false);
  const [sendingOnlineId, setSendingOnlineId] = useState<string | null>(null);
  const [collectingOnlineId, setCollectingOnlineId] = useState<string | null>(null);
  const [collectedOnlineIds, setCollectedOnlineIds] = useState<Record<string, boolean>>({});

  const bilingualData = useMemo(() => getBilingualEmojiData(), []);
  const emojiMartI18n = useMemo(() => getEmojiMartI18n(locale), [locale]);

  const inlineCustomEmotes = useMemo(
    () => customEmotes.filter((item) => item.usage.includes('emoticon')),
    [customEmotes],
  );

  // Resolve authenticated media URLs for inline custom emotes so Emoji Mart can display them natively
  useEffect(() => {
    if (!session || inlineCustomEmotes.length === 0) return;
    let cancelled = false;

    const loadMissing = async () => {
      const updates: Record<string, string> = {};
      await Promise.all(
        inlineCustomEmotes.slice(0, 60).map(async (item) => {
          try {
            const url = await resolveAuthenticatedMediaUrl(session, item.url, {
              width: 96,
              height: 96,
              method: 'scale',
            });
            if (url) updates[item.shortcode] = url;
          } catch {
            // ignore individual media load error
          }
        }),
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setResolvedInlineUrls((prev) => ({ ...prev, ...updates }));
      }
    };

    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [session, inlineCustomEmotes]);

  const emojiMartCustomCategories = useMemo(() => {
    const ready = inlineCustomEmotes
      .filter((item) => Boolean(resolvedInlineUrls[item.shortcode]))
      .map((item) => ({
        id: item.shortcode,
        name: item.body || item.shortcode,
        keywords: [
          item.shortcode,
          ...(item.body ? item.body.split(/[\s,，]+/).filter(Boolean) : []),
        ],
        skins: [{ src: resolvedInlineUrls[item.shortcode] }],
      }));

    if (ready.length === 0) return undefined;
    return [
      {
        id: 'matrix-custom-emotes',
        name: t.stickers.tabCustom,
        emojis: ready,
      },
    ];
  }, [inlineCustomEmotes, resolvedInlineUrls, t.stickers.tabCustom]);

  // Outside click / Escape dismissal (paused while Manager modal is open)
  useEffect(() => {
    if (managerOpen) return;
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
  }, [onClose, managerOpen]);

  // Debounced online sticker search when Tab 3 is active
  useEffect(() => {
    if (activeTab !== 'online') return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setOnlineLoading(true);
      setOnlineError(false);
      try {
        const params = new URLSearchParams({
          q: onlineQuery.trim(),
          source: onlineSource,
          limit: '32',
        });
        let data: {
          items?: OnlineStickerItem[];
          availableSources?: OnlineSource[];
        } | null = null;

        try {
          const res = await fetch(`/api/stickers/search?${params.toString()}`, {
            signal: controller.signal,
          });
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && contentType.includes('application/json')) {
            data = (await res.json()) as {
              items?: OnlineStickerItem[];
              availableSources?: OnlineSource[];
            };
          }
        } catch (apiErr) {
          if ((apiErr as Error).name === 'AbortError') throw apiErr;
        }

        if (data) {
          setOnlineItems(Array.isArray(data.items) ? data.items : []);
          if (Array.isArray(data.availableSources) && data.availableSources.length > 0) {
            setAvailableSources(data.availableSources);
          }
        } else if (onlineSource === 'chinesebqb') {
          const fallbackItems = await searchChineseBqbClientFallback(
            onlineQuery.trim(),
            32,
            controller.signal,
          );
          setOnlineItems(fallbackItems);
          setAvailableSources(['chinesebqb']);
        } else {
          throw new Error('Online search API unavailable');
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setOnlineError(true);
          setOnlineItems([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setOnlineLoading(false);
        }
      }
    }, onlineQuery.trim() ? 300 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, onlineQuery, onlineSource]);

  const filteredCustomEmotes = useMemo(() => {
    const q = customQuery.trim().toLowerCase();
    return customEmotes.filter((item) => {
      if (customMode === 'inline' && !item.usage.includes('emoticon')) return false;
      if (customMode === 'sticker' && !item.usage.includes('sticker')) return false;
      if (!q) return true;
      return (
        item.shortcode.toLowerCase().includes(q) ||
        (item.body && item.body.toLowerCase().includes(q))
      );
    });
  }, [customEmotes, customMode, customQuery]);

  const handleEmojiMartSelect = useCallback(
    (payload: EmojiMartSelectPayload) => {
      if (payload?.native) {
        onSelect(payload.native);
      } else if (payload?.id) {
        onSelectInlineEmote(payload.id);
      }
    },
    [onSelect, onSelectInlineEmote],
  );

  const handleCustomItemTap = (item: CustomEmoteItem) => {
    if (customMode === 'inline' || !item.usage.includes('sticker')) {
      onSelectInlineEmote(item.shortcode);
      return;
    }
    void onSendSticker({
      url: item.url,
      body: item.body || item.shortcode,
      info: item.info,
    });
  };

  const handleSendOnlineSticker = useCallback(
    async (item: OnlineStickerItem) => {
      setSendingOnlineId(item.id);
      try {
        const file = await fetchOnlineStickerFile(item);
        await onSendSticker({
          file,
          body: item.title || 'Sticker',
        });
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `${t.stickers.onlineSendFailed}: ${err.message}`
            : t.stickers.onlineSendFailed,
        );
      } finally {
        setSendingOnlineId((prev) => (prev === item.id ? null : prev));
      }
    },
    [onSendSticker, pushToast, t.stickers.onlineSendFailed],
  );

  const handleCollectOnlineSticker = useCallback(
    async (item: OnlineStickerItem) => {
      setCollectingOnlineId(item.id);
      try {
        const file = await fetchOnlineStickerFile(item);
        await addCustomEmote({
          file,
          shortcode: sanitizeEmoteShortcode(item.title) || 'sticker',
          body: item.title || 'Sticker',
          usage: ['sticker', 'emoticon'],
        });
        setCollectedOnlineIds((prev) => ({ ...prev, [item.id]: true }));
        pushToast('success', t.stickers.onlineCollectSuccess);
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `${t.stickers.onlineCollectFailed}: ${err.message}`
            : t.stickers.onlineCollectFailed,
        );
      } finally {
        setCollectingOnlineId((prev) => (prev === item.id ? null : prev));
      }
    },
    [addCustomEmote, pushToast, t.stickers.onlineCollectSuccess, t.stickers.onlineCollectFailed],
  );

  const trendingChips = locale === 'zh-CN' ? TRENDING_CHIPS_ZH : TRENDING_CHIPS_EN;

  const sourceLabel = (src: OnlineSource) => {
    if (src === 'klipy') return t.stickers.onlineSourceKlipy;
    if (src === 'giphy') return t.stickers.onlineSourceGiphy;
    return t.stickers.onlineSourceChinese;
  };

  return (
    <>
      <div
        ref={rootRef}
        role="dialog"
        aria-label={t.composer.emojiTrigger}
        className="mt-2 -mx-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-[#F7F7F7] dark:bg-[#111720] pb-[env(safe-area-inset-bottom)] sm:mt-0 sm:mx-0 sm:pb-0 sm:absolute sm:left-0 sm:right-auto sm:bottom-full sm:mb-2 sm:z-40 sm:w-[376px] sm:rounded-2xl sm:bg-white/95 sm:dark:bg-[#141B24]/95 sm:backdrop-blur-xl sm:border sm:border-slate-200/90 sm:dark:border-slate-700/80 sm:shadow-[0_18px_48px_-12px_rgba(15,23,42,0.3)] sm:dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col"
      >
        {/* Top 3-Tab Segmented Switcher */}
        <div className="px-2.5 py-2 border-b border-slate-200/75 dark:border-slate-800 bg-white/80 dark:bg-[#141B24] flex items-center gap-1.5 shrink-0">
          <div className="flex-1 grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 p-0.5">
            {(
              [
                { id: 'emoji', label: t.stickers.tabEmoji, icon: <Smile className="h-3.5 w-3.5" /> },
                { id: 'custom', label: t.stickers.tabCustom, icon: <Sticker className="h-3.5 w-3.5" /> },
                { id: 'online', label: t.stickers.tabOnline, icon: <Globe className="h-3.5 w-3.5" /> },
              ] as Array<{ id: PickerTab; label: string; icon: React.ReactNode }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-9 sm:h-7.5 rounded-[9px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#1E2836] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'custom' && (
            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              title={t.stickers.manageButton}
              className="h-9 sm:h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#1A222E] text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.stickers.manageButton}</span>
            </button>
          )}
        </div>

        {/* Tab 1: Official Emoji Mart (Bilingual ZH/EN + Apple Spritesheet + Custom Inline Emotes) */}
        {activeTab === 'emoji' && (
          <div className="h-[min(350px,46dvh)] sm:h-[372px] w-full overflow-hidden [&_em-emoji-picker]:w-full [&_em-emoji-picker]:h-full [&_em-emoji-picker]:min-h-0 [&_em-emoji-picker]:max-h-full [&_em-emoji-picker]:border-0 [&_em-emoji-picker]:shadow-none [&_em-emoji-picker]:rounded-none">
            <Picker
              data={bilingualData}
              i18n={emojiMartI18n}
              theme={resolvedTheme}
              set="apple"
              getSpritesheetURL={getAppleSpritesheetUrl}
              getImageURL={getAppleEmojiImageUrl}
              custom={emojiMartCustomCategories}
              onEmojiSelect={handleEmojiMartSelect}
              navPosition="top"
              searchPosition="sticky"
              previewPosition="none"
              skinTonePosition="search"
              dynamicWidth={true}
              maxFrequentRows={2}
              autoFocus={false}
            />
          </div>
        )}

        {/* Tab 2: Matrix-Synced Custom Stickers & Inline Emotes */}
        {activeTab === 'custom' && (
          <div className="h-[min(350px,46dvh)] sm:h-[372px] flex flex-col">
            <div className="px-2.5 py-2 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={customQuery}
                  onChange={(e) => setCustomQuery(e.target.value)}
                  placeholder={t.stickers.customSearchPlaceholder}
                  className="w-full h-9 sm:h-8 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#1A222E] pl-8 pr-2.5 text-[16px] sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                />
              </div>

              <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-900 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCustomMode('sticker')}
                  className={`h-8 sm:h-7 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                    customMode === 'sticker'
                      ? 'bg-white dark:bg-[#1E2836] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t.stickers.modeSticker}
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode('inline')}
                  className={`h-8 sm:h-7 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                    customMode === 'inline'
                      ? 'bg-white dark:bg-[#1E2836] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t.stickers.modeInline}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              {customEmotes.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-5 gap-2.5">
                  <div className="h-11 w-11 rounded-2xl bg-teal-600/10 dark:bg-teal-400/10 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                    <Sticker className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.stickers.customEmptyTitle}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {t.stickers.customEmptyDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManagerOpen(true)}
                    className="mt-1 h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.stickers.customUploadFirst}</span>
                  </button>
                </div>
              ) : filteredCustomEmotes.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
                  {t.composer.emojiEmpty}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {filteredCustomEmotes.map((item) => {
                    const supportsBoth =
                      item.usage.includes('sticker') && item.usage.includes('emoticon');
                    return (
                      <div
                        key={item.shortcode}
                        className="group relative flex flex-col items-center rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#18212E] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => handleCustomItemTap(item)}
                          title={
                            customMode === 'inline'
                              ? `:${item.shortcode}: · ${t.stickers.insertInlineTooltip}`
                              : `${item.body || item.shortcode} · ${t.stickers.sendStickerTooltip}`
                          }
                          className="w-full aspect-square p-2 flex items-center justify-center hover:bg-slate-100/70 dark:hover:bg-slate-800/70 active:scale-95 transition-all"
                        >
                          <MxcEmoteImage
                            mxcUrl={item.url}
                            alt={`:${item.shortcode}:`}
                            title={item.body || item.shortcode}
                            className="max-h-full max-w-full"
                          />
                        </button>

                        <div className="w-full px-1.5 pb-1 text-center text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          :{item.shortcode}:
                        </div>

                        {supportsBoth && customMode === 'sticker' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectInlineEmote(item.shortcode);
                            }}
                            title={t.stickers.insertInlineTooltip}
                            aria-label={t.stickers.insertInlineTooltip}
                            className="absolute top-1 right-1 h-6 w-6 rounded-md bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 shadow-2xs flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            <Type className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Online GIF & Sticker Search + 1-Click Send & Collect */}
        {activeTab === 'online' && (
          <div className="h-[min(350px,46dvh)] sm:h-[372px] flex flex-col">
            <div className="px-2.5 pt-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-800 space-y-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={onlineQuery}
                    onChange={(e) => setOnlineQuery(e.target.value)}
                    placeholder={t.stickers.onlineSearchPlaceholder}
                    className="w-full h-9 sm:h-8 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#1A222E] pl-8 pr-2.5 text-[16px] sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                  />
                </div>

                {availableSources.length > 1 && (
                  <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-900 p-0.5 shrink-0">
                    {availableSources.map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setOnlineSource(src)}
                        className={`h-8 sm:h-7 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                          onlineSource === src
                            ? 'bg-white dark:bg-[#1E2836] text-teal-700 dark:text-teal-300 shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {sourceLabel(src)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Trending Filter Buttons */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {trendingChips.map((chip) => {
                  const selected = onlineQuery.trim() === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setOnlineQuery(selected ? '' : chip)}
                      className={`h-7 sm:h-6 px-2 rounded-md text-[11px] font-medium transition-colors shrink-0 whitespace-nowrap ${
                        selected
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-200/65 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              {onlineLoading ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>{t.stickers.onlineLoading}</span>
                </div>
              ) : onlineError ? (
                <div className="h-full flex items-center justify-center text-center px-4 text-xs text-slate-400 dark:text-slate-500">
                  {t.stickers.onlineError}
                </div>
              ) : onlineItems.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center px-4 text-xs text-slate-400 dark:text-slate-500">
                  {t.stickers.onlineEmpty}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {onlineItems.map((item) => (
                    <OnlineStickerCard
                      key={`${item.source}-${item.id}`}
                      item={item}
                      sending={sendingOnlineId === item.id}
                      collecting={collectingOnlineId === item.id}
                      collected={Boolean(collectedOnlineIds[item.id])}
                      collectTitle={t.stickers.onlineCollectAction}
                      collectedTitle={t.stickers.onlineCollected}
                      onSend={() => void handleSendOnlineSticker(item)}
                      onCollect={() => void handleCollectOnlineSticker(item)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <CustomEmoteManagerModal open={managerOpen} onClose={() => setManagerOpen(false)} />
    </>
  );
};
