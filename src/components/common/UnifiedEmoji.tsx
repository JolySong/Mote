import React, { useState } from 'react';
import { parse } from '@twemoji/parser';

const PRIMARY_BASE = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/';
const FALLBACK_BASE = 'https://fastly.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/';

const ASCII_ONLY_REGEX = /^[\x00-\x7F]*$/;
const emojiAssetCache = new Map<string, string | null>();

/**
 * Extracts the Twemoji SVG filename (e.g. `1f600.svg`) for a single emoji string.
 */
function resolveSvgFilename(emoji: string): string | null {
  if (!emoji) return null;
  if (emojiAssetCache.has(emoji)) {
    return emojiAssetCache.get(emoji) ?? null;
  }

  const entities = parse(emoji, { assetType: 'svg' });
  let filename: string | null = null;
  if (entities.length > 0 && entities[0].url) {
    const idx = entities[0].url.lastIndexOf('/');
    filename = idx >= 0 ? entities[0].url.slice(idx + 1) : null;
  }

  if (emojiAssetCache.size > 4000) {
    emojiAssetCache.clear();
  }
  emojiAssetCache.set(emoji, filename);
  return filename;
}

/**
 * Returns true if the string consists exclusively of 1..3 emojis (plus whitespace).
 */
export function isPureEmojiMessage(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || ASCII_ONLY_REGEX.test(trimmed)) return false;
  const entities = parse(trimmed, { assetType: 'svg' });
  if (entities.length === 0 || entities.length > 3) return false;

  let cursor = 0;
  for (const ent of entities) {
    const gap = trimmed.slice(cursor, ent.indices[0]);
    if (gap.trim().length > 0) return false;
    cursor = ent.indices[1];
  }
  return trimmed.slice(cursor).trim().length === 0;
}

interface EmojiIconProps {
  emoji: string;
  sizeClass?: string;
  className?: string;
  title?: string;
}

/**
 * Renders a unified cross-platform Twemoji SVG for any Unicode emoji.
 * Automatically preserves native Unicode text on copy (`alt={emoji}`), tries a secondary
 * mirror if the primary CDN fails, and gracefully falls back to native Unicode offline.
 */
export const EmojiIcon: React.FC<EmojiIconProps> = React.memo(
  ({ emoji, sizeClass = 'h-[1.22em] w-[1.22em]', className = '', title }) => {
    const filename = resolveSvgFilename(emoji);
    const [stage, setStage] = useState<'primary' | 'fallback' | 'native'>(
      filename ? 'primary' : 'native',
    );

    if (!filename || stage === 'native') {
      return (
        <span className={`inline-block leading-none ${className}`} title={title}>
          {emoji}
        </span>
      );
    }

    const src = `${stage === 'primary' ? PRIMARY_BASE : FALLBACK_BASE}${filename}`;

    return (
      <img
        src={src}
        alt={emoji}
        title={title}
        draggable={false}
        loading="lazy"
        decoding="async"
        onError={() => {
          setStage((prev) => (prev === 'primary' ? 'fallback' : 'native'));
        }}
        className={`inline-block shrink-0 object-contain select-text align-[-0.2em] ${sizeClass} ${className}`}
      />
    );
  },
);

EmojiIcon.displayName = 'EmojiIcon';

/**
 * Splits a plain text segment into plain text + `<EmojiIcon />` nodes.
 * Zero-cost fast path for ASCII-only strings.
 */
export function renderTextWithEmojis(
  text: string,
  keyPrefix: string,
  sizeClass = 'h-[1.22em] w-[1.22em] mx-[0.05em]',
): React.ReactNode {
  if (!text || ASCII_ONLY_REGEX.test(text)) {
    return text;
  }

  const entities = parse(text, { assetType: 'svg' });
  if (entities.length === 0) {
    return text;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    const [start, end] = ent.indices;
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    nodes.push(
      <EmojiIcon
        key={`${keyPrefix}-e-${i}`}
        emoji={ent.text}
        sizeClass={sizeClass}
      />,
    );
    cursor = end;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

export const EmojiText: React.FC<{
  text: string;
  sizeClass?: string;
}> = React.memo(({ text, sizeClass }) => {
  return <>{renderTextWithEmojis(text, 'et', sizeClass)}</>;
});

EmojiText.displayName = 'EmojiText';
