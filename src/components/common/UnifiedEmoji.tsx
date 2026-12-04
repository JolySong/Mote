import React, { useState } from 'react';
import { parse } from '@twemoji/parser';

// Apple 画风资源：npmmirror 文件 CDN 为主源（国内稳定），jsdelivr 为备用镜像
const MIRROR_BASES = [
  'https://registry.npmmirror.com/emoji-datasource-apple/15.1.2/files/img/apple/64/',
  'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/',
];

const ASCII_ONLY_REGEX = /^[\x00-\x7F]*$/;
const emojiAssetCache = new Map<string, string[] | null>();

// Apple 资源对 FE0F 的收录与 Twemoji 命名不完全一致，
// 依次尝试原始序列、去除 FE0F、末尾补 FE0F 三种文件名
function resolvePngCandidates(emoji: string): string[] | null {
  if (!emoji) return null;
  if (emojiAssetCache.has(emoji)) {
    return emojiAssetCache.get(emoji) ?? null;
  }

  const entities = parse(emoji, { assetType: 'svg' });
  if (entities.length === 0 || !entities[0].url) {
    emojiAssetCache.set(emoji, null);
    return null;
  }

  const url = entities[0].url;
  const twemojiName = url.slice(url.lastIndexOf('/') + 1).replace(/\.svg$/, '');

  // Apple 数据源文件名要求每个码点 4 位补零，且按键帽（如 1️⃣）在 20e3 前含 fe0f
  const padded = twemojiName
    .split('-')
    .map((p) => p.padStart(4, '0'))
    .join('-');
  const parts = padded.split('-');

  const candidates: string[] = [padded];
  const withoutFe0f = parts.filter((p) => p !== 'fe0f').join('-');
  if (withoutFe0f !== padded) {
    candidates.push(withoutFe0f);
  } else if (parts.length === 3 && parts[2] === '20e3') {
    candidates.push([parts[0], 'fe0f', parts[2]].join('-'));
  } else if (parts.length === 1) {
    candidates.push(`${padded}-fe0f`);
  }

  if (emojiAssetCache.size > 4000) {
    emojiAssetCache.clear();
  }
  emojiAssetCache.set(emoji, candidates);
  return candidates;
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
 * Renders a unified cross-platform Apple-style emoji PNG for any Unicode emoji.
 * Automatically preserves native Unicode text on copy (`alt={emoji}`), tries
 * alternate FE0F filenames and a secondary mirror on load failure, and
 * gracefully falls back to native Unicode offline.
 */
export const EmojiIcon: React.FC<EmojiIconProps> = React.memo(
  ({ emoji, sizeClass = 'h-[1.22em] w-[1.22em]', className = '', title }) => {
    const candidates = resolvePngCandidates(emoji);
    const [stage, setStage] = useState(0);
    const totalStages = candidates ? candidates.length * MIRROR_BASES.length : 0;

    if (!candidates || stage >= totalStages) {
      return (
        <span className={`inline-block leading-none ${className}`} title={title}>
          {emoji}
        </span>
      );
    }

    const src = `${MIRROR_BASES[Math.floor(stage / candidates.length)]}${candidates[stage % candidates.length]}.png`;

    return (
      <img
        src={src}
        alt={emoji}
        title={title}
        draggable={false}
        loading="lazy"
        decoding="async"
        onError={() => {
          setStage((prev) => prev + 1);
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
