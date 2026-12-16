import type { CustomEmoteItem, CustomEmoteUsage, MatrixMediaInfo } from '../../types';

export const USER_EMOTES_ACCOUNT_DATA_TYPE = 'im.ponies.user_emotes';
export const MAX_CUSTOM_EMOTE_BYTES = 8 * 1024 * 1024; // 8 MB

const ALLOWED_EMOTE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
]);

export function sanitizeEmoteShortcode(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^:+|:+$/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .slice(0, 32);
  return cleaned;
}

export function generateUniqueShortcode(baseName: string, existing: CustomEmoteItem[]): string {
  const existingLower = new Set(existing.map((e) => e.shortcode.toLowerCase()));
  let base = sanitizeEmoteShortcode(baseName);
  if (!base) {
    base = `sticker_${Date.now().toString(36).slice(-5)}`;
  }
  if (!existingLower.has(base.toLowerCase())) {
    return base;
  }
  for (let i = 2; i < 999; i++) {
    const candidate = `${base.slice(0, 28)}_${i}`;
    if (!existingLower.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${base.slice(0, 24)}_${Date.now().toString(36).slice(-5)}`;
}

export function parseUserEmotesAccountData(
  content: Record<string, unknown> | null | undefined,
): CustomEmoteItem[] {
  if (!content || typeof content !== 'object') return [];
  const rawImages = content.images;
  if (!rawImages || typeof rawImages !== 'object' || Array.isArray(rawImages)) {
    return [];
  }

  const result: CustomEmoteItem[] = [];
  for (const [rawCode, rawEntry] of Object.entries(rawImages as Record<string, unknown>)) {
    const shortcode = sanitizeEmoteShortcode(rawCode);
    if (!shortcode || !rawEntry || typeof rawEntry !== 'object') continue;
    const entry = rawEntry as Record<string, unknown>;
    const url = typeof entry.url === 'string' ? entry.url.trim() : '';
    if (!url.startsWith('mxc://')) continue;

    const rawUsage = Array.isArray(entry.usage) ? entry.usage : [];
    const usage: CustomEmoteUsage[] = [];
    for (const u of rawUsage) {
      if (u === 'sticker' || u === 'emoticon') {
        if (!usage.includes(u)) usage.push(u);
      }
    }
    if (usage.length === 0) {
      usage.push('sticker', 'emoticon');
    }

    const rawInfo = entry.info && typeof entry.info === 'object' ? (entry.info as MatrixMediaInfo) : undefined;
    const addedAt = typeof entry['im.continuwuity.added_at'] === 'number'
      ? entry['im.continuwuity.added_at']
      : undefined;

    result.push({
      shortcode,
      url,
      body: typeof entry.body === 'string' && entry.body.trim() ? entry.body.trim() : shortcode,
      usage,
      info: rawInfo,
      addedAt,
    });
  }

  result.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  return result;
}

export function serializeUserEmotesAccountData(
  items: CustomEmoteItem[],
): Record<string, unknown> {
  const images: Record<string, unknown> = {};
  for (const item of items) {
    const code = sanitizeEmoteShortcode(item.shortcode);
    if (!code || !item.url.startsWith('mxc://')) continue;
    images[code] = {
      url: item.url,
      body: item.body?.trim() || code,
      usage: item.usage.length > 0 ? item.usage : ['sticker', 'emoticon'],
      ...(item.info ? { info: item.info } : {}),
      ...(item.addedAt ? { 'im.continuwuity.added_at': item.addedAt } : {}),
    };
  }
  return {
    images,
    pack: {
      display_name: 'Personal Stickers',
    },
  };
}

/**
 * Safely extracts inline custom emotes (`<img data-mx-emoticon src="mxc://..." alt=":code:" />`)
 * from Matrix `org.matrix.custom.html` formatted_body without ever injecting raw HTML into the DOM.
 */
export function extractCustomEmotesFromHtml(
  formattedBody?: string,
): Record<string, string> | undefined {
  if (!formattedBody || !formattedBody.includes('mxc://') || !formattedBody.includes('emoticon')) {
    return undefined;
  }

  const map: Record<string, string> = {};

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(formattedBody, 'text/html');
      const imgs = doc.querySelectorAll('img[data-mx-emoticon]');
      imgs.forEach((img) => {
        const src = (img.getAttribute('src') || '').trim();
        if (!src.startsWith('mxc://')) return;
        const alt = (img.getAttribute('alt') || img.getAttribute('title') || '').trim();
        const code = sanitizeEmoteShortcode(alt);
        if (code) {
          map[code] = src;
        }
      });
    } catch {
      // Fallback to safe regex scan below
    }
  }

  if (Object.keys(map).length === 0) {
    const imgRegex = /<img\b[^>]*data-mx-emoticon[^>]*>/gi;
    let match: RegExpExecArray | null;
    while ((match = imgRegex.exec(formattedBody)) !== null) {
      const tag = match[0];
      const srcMatch = /\bsrc=["'](mxc:\/\/[^"'\s<>]+)["']/i.exec(tag);
      const altMatch = /\b(?:alt|title)=["']([^"']+)["']/i.exec(tag);
      if (srcMatch && altMatch) {
        const code = sanitizeEmoteShortcode(altMatch[1]);
        if (code) {
          map[code] = srcMatch[1];
        }
      }
    }
  }

  return Object.keys(map).length > 0 ? map : undefined;
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replaces `:shortcode:` tokens inside safe text portions of already-escaped HTML
 * (never touching existing HTML tags/attributes) with standard Matrix MSC2545 `data-mx-emoticon` img tags.
 */
export function injectInlineEmotesIntoHtml(
  escapedHtml: string,
  emotes: CustomEmoteItem[],
): { html: string; matchedEmotes: Record<string, string> } {
  const inlineEmotes = emotes.filter(
    (e) => e.usage.includes('emoticon') && e.url.startsWith('mxc://'),
  );
  if (inlineEmotes.length === 0 || !escapedHtml.includes(':')) {
    return { html: escapedHtml, matchedEmotes: {} };
  }

  const byCode = new Map<string, CustomEmoteItem>();
  for (const emote of inlineEmotes) {
    byCode.set(emote.shortcode.toLowerCase(), emote);
  }

  const matchedEmotes: Record<string, string> = {};
  const tagSplitRegex = /(<[^>]+>)/g;
  const shortcodeRegex = /:([\p{L}\p{N}_-]{1,32}):/gu;

  const segments = escapedHtml.split(tagSplitRegex);
  const rebuilt = segments
    .map((seg) => {
      if (seg.startsWith('<') && seg.endsWith('>')) {
        return seg;
      }
      return seg.replace(shortcodeRegex, (full, code: string) => {
        const found = byCode.get(code.toLowerCase());
        if (!found) return full;
        matchedEmotes[found.shortcode] = found.url;
        const safeCode = escapeHtmlAttr(`:${found.shortcode}:`);
        const safeUrl = escapeHtmlAttr(found.url);
        return `<img data-mx-emoticon src="${safeUrl}" alt="${safeCode}" title="${safeCode}" height="32" />`;
      });
    })
    .join('');

  return { html: rebuilt, matchedEmotes };
}

export function validateEmoteFile(file: File): void {
  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_EMOTE_MIMES.has(mime)) {
    throw new Error('仅支持 PNG、JPG、GIF、WebP 格式图片');
  }
  if (!mime && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) {
    throw new Error('仅支持 PNG、JPG、GIF、WebP 格式图片');
  }
  if (file.size > MAX_CUSTOM_EMOTE_BYTES) {
    throw new Error('表情图片大小不能超过 8 MB');
  }
}

/**
 * Inspects sticker dimensions and downscales oversized static images (> 512px)
 * while preserving animated GIF/WebP files completely untouched.
 */
export async function prepareStickerFile(
  file: File,
): Promise<{ file: File; width?: number; height?: number }> {
  validateEmoteFile(file);

  const mime = (file.type || '').toLowerCase();
  const isAnimatedCandidate =
    mime === 'image/gif' ||
    mime === 'image/webp' ||
    /\.(gif|webp)$/i.test(file.name);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法解析图片文件'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;
    const maxDim = 512;

    if (isAnimatedCandidate || (naturalW <= maxDim && naturalH <= maxDim)) {
      return { file, width: naturalW || undefined, height: naturalH || undefined };
    }

    const scale = Math.min(maxDim / naturalW, maxDim / naturalH);
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, width: naturalW, height: naturalH };
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const targetMime = mime === 'image/png' ? 'image/png' : 'image/webp';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, 0.9),
    );
    if (!blob) {
      return { file, width: naturalW, height: naturalH };
    }

    const ext = targetMime === 'image/png' ? '.png' : '.webp';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'sticker';
    const resized = new File([blob], `${baseName}${ext}`, {
      type: targetMime,
      lastModified: Date.now(),
    });
    return { file: resized, width: targetW, height: targetH };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
