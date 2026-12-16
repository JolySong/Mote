import appleEmojiDataRaw from '@emoji-mart/data/sets/15/apple.json';
import i18nZh from '@emoji-mart/data/i18n/zh.json';
import i18nEn from '@emoji-mart/data/i18n/en.json';
import zhCompact from 'emojibase-data/zh/compact.json';
import type { Locale } from '../types';

interface EmojiMartSkin {
  unified: string;
  native: string;
  x?: number;
  y?: number;
}

interface EmojiMartEntry {
  id: string;
  name: string;
  keywords?: string[];
  emoticons?: string[];
  skins: EmojiMartSkin[];
  version?: number;
}

interface EmojiMartDataset {
  categories: Array<{ id: string; emojis: string[] }>;
  emojis: Record<string, EmojiMartEntry>;
  aliases?: Record<string, string>;
  sheet?: { cols: number; rows: number };
}

interface EmojibaseCompactItem {
  hexcode: string;
  label: string;
  tags?: string[];
  unicode?: string;
}

const APPLE_DATASOURCE_VERSION = '15.0.1';

let cachedBilingualData: EmojiMartDataset | null = null;

function normalizeHexcode(hex: string): string {
  return hex.trim().toLowerCase();
}

function stripFe0f(hex: string): string {
  return hex
    .split('-')
    .filter((part) => part !== 'fe0f')
    .join('-');
}

/**
 * Lazily builds a bilingual (Chinese + English) Apple-set Emoji Mart dataset by
 * merging Unicode CLDR Simplified Chinese labels and keywords from
 * `emojibase-data/zh` into `@emoji-mart/data/sets/15/apple.json` (preserving
 * exact Apple spritesheet `x`/`y` coordinates so every platform renders iOS Apple emojis).
 */
export function getBilingualEmojiData(): EmojiMartDataset {
  if (cachedBilingualData) {
    return cachedBilingualData;
  }

  const zhByHex = new Map<string, EmojibaseCompactItem>();
  const zhByStripped = new Map<string, EmojibaseCompactItem>();

  for (const item of zhCompact as EmojibaseCompactItem[]) {
    if (!item?.hexcode) continue;
    const norm = normalizeHexcode(item.hexcode);
    zhByHex.set(norm, item);
    const stripped = stripFe0f(norm);
    if (!zhByStripped.has(stripped)) {
      zhByStripped.set(stripped, item);
    }
  }

  const base = appleEmojiDataRaw as unknown as EmojiMartDataset;
  const mergedEmojis: Record<string, EmojiMartEntry> = {};

  for (const [id, entry] of Object.entries(base.emojis)) {
    const firstUnified = entry.skins?.[0]?.unified
      ? normalizeHexcode(entry.skins[0].unified)
      : '';
    const zh =
      (firstUnified && zhByHex.get(firstUnified)) ||
      (firstUnified && zhByStripped.get(stripFe0f(firstUnified))) ||
      undefined;

    if (!zh) {
      mergedEmojis[id] = entry;
      continue;
    }

    const keywordSet = new Set<string>(entry.keywords || []);
    if (zh.label) {
      keywordSet.add(zh.label);
    }
    if (Array.isArray(zh.tags)) {
      for (const tag of zh.tags) {
        if (tag) keywordSet.add(tag);
      }
    }

    mergedEmojis[id] = {
      ...entry,
      keywords: Array.from(keywordSet),
    };
  }

  cachedBilingualData = {
    ...base,
    emojis: mergedEmojis,
  };
  return cachedBilingualData;
}

export function getEmojiMartI18n(locale: Locale) {
  return locale === 'zh-CN' ? i18nZh : i18nEn;
}

/**
 * Forces the Apple (iOS) spritesheet matching `@emoji-mart/data/sets/15/apple.json`
 * (61x61 grid, 4026x4026px) across all operating systems.
 */
export function getAppleSpritesheetUrl(): string {
  return `https://registry.npmmirror.com/emoji-datasource-apple/${APPLE_DATASOURCE_VERSION}/files/img/apple/sheets-256/64.png`;
}

/**
 * Forces individual Apple (iOS) 64px PNGs for any non-spritesheet emoji slot in Emoji Mart.
 */
export function getAppleEmojiImageUrl(_set: string, unified: string): string {
  const safeUnified = /^[0-9a-f-]+$/i.test(unified) ? unified.toLowerCase() : '1f600';
  return `https://registry.npmmirror.com/emoji-datasource-apple/${APPLE_DATASOURCE_VERSION}/files/img/apple/64/${safeUnified}.png`;
}
