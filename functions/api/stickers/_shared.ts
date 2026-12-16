export interface StickerEnv {
  KLIPY_API_KEY?: string;
  GIPHY_API_KEY?: string;
}

export interface PagesFunctionContext {
  request: Request;
  env: StickerEnv;
}

export interface OnlineStickerItem {
  id: string;
  title: string;
  category: string;
  previewUrl: string;
  sourceUrl: string;
  source: 'chinesebqb' | 'klipy' | 'giphy';
  width?: number;
  height?: number;
  mimeType?: string;
}

interface ChineseBqbIndexedItem {
  id: string;
  title: string;
  category: string;
  searchHaystack: string;
  url: string;
  mimeType: string;
}

const ALLOWED_IMAGE_HOSTS = new Set<string>([
  'cdn.jsdelivr.net',
  'raw.githubusercontent.com',
  'static.klipy.com',
  'media.klipy.com',
  'media.giphy.com',
  'media0.giphy.com',
  'media1.giphy.com',
  'media2.giphy.com',
  'media3.giphy.com',
  'media4.giphy.com',
  'i.giphy.com',
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
]);

export const MAX_STICKER_BYTES = 8 * 1024 * 1024; // 8 MB

const CHINESEBQB_TREE_API_URL =
  'https://api.github.com/repos/zhaoolee/ChineseBQB/git/trees/master?recursive=1';
const CHINESEBQB_RAW_BASE = 'https://raw.githubusercontent.com/zhaoolee/ChineseBQB/master/';
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

let chineseBqbCache: { items: ChineseBqbIndexedItem[]; loadedAt: number } | null = null;
let chineseBqbLoadPromise: Promise<ChineseBqbIndexedItem[]> | null = null;

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]'
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || lower.includes(':')) {
    return true;
  }
  return !ALLOWED_IMAGE_HOSTS.has(lower);
}

export function validateAllowedImageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrDisallowedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function guessMimeTypeFromUrl(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.png')) return 'image/png';
  return 'image/jpeg';
}

function encodeRepoPathToRawUrl(repoPath: string): string {
  const encoded = repoPath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${CHINESEBQB_RAW_BASE}${encoded}`;
}

function cleanCategoryName(rawCategory: string): string {
  return rawCategory
    .replace(/^\d+/, '')
    .replace(/BQB$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function extractReadableTitleFromPath(repoPath: string, category: string): string {
  const segments = repoPath.split('/').filter(Boolean);
  const lastSeg = segments[segments.length - 1] || '';
  const cleaned = lastSeg
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/^[0-9a-f]{16,}$/i, '')
    .replace(/^[0-9_\-\s]+/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (cleaned && cleaned.length >= 2) {
    return cleaned.slice(0, 40);
  }
  return category || '表情包';
}

const KEYWORD_SYNONYMS: Record<string, string[]> = {
  开心: ['开心', 'happy', '开心鸭', '滑稽', '哈哈', '笑', '假笑', '可爱', '皮卡丘'],
  笑: ['笑', '哈哈', '滑稽', 'funny', '假笑', '金馆长', '张学友', '姚明', '花泽香菜'],
  滑稽: ['滑稽', 'funny', '金馆长', '沙雕', '假笑'],
  摸鱼: ['摸鱼', '程序员', 'programmer', '饮茶', '茶', '上班', '工作', '躺平', '咸鱼', '累'],
  程序员: ['程序员', 'programmer', '代码', 'bug', 'ai', '人工智能', '浏览器'],
  谢谢: ['谢谢', '感谢', '抱拳', '鞠躬', '心心', '可爱', '拍一拍'],
  猫: ['猫', 'cat', '喵', '猫咪', 'mur猫', '猫和老鼠'],
  猫猫: ['猫', 'cat', '喵', '猫咪', 'mur猫', '猫和老鼠'],
  狗: ['狗', 'dog', '柴犬', '旺财', '汪'],
  熊猫: ['熊猫', 'panda', '金馆长', '熊本熊'],
  点赞: ['点赞', '赞', '棒', '厉害', '牛', 'ok', 'good', '滑稽', '拍一拍'],
  无语: ['无语', '沉默', '问号', '迷惑', '尴尬', '冷漠', '汗', '假笑', '鲁迅', '苏大强'],
  加油: ['加油', '冲', '努力', '奥特曼', '亮剑', '皮卡丘', '悟空'],
  晚安: ['晚安', '睡觉', '困', '梦', 'sleep', '猫', '仓鼠'],
  生气: ['生气', '气', '怒', '滚', '打人', '胖虎', '亮剑', '甄嬛传'],
  委屈: ['委屈', '哭', '难过', '伤心', '泪', 'sad', 'cry', '仓鼠', '可怜'],
  比心: ['比心', '心心', 'allheart', '爱', '喜欢', '亲', '抱抱', 'love', 'heart', '情侣'],
  吃: ['吃', 'eat', '干饭', '喝', '饮茶', '猪', '仓鼠'],
};

function expandChineseQuery(rawQuery: string): string[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return [];
  const baseTerms = trimmed.split(/\s+/).filter(Boolean);
  const expanded = new Set<string>(baseTerms);
  for (const term of baseTerms) {
    const syns = KEYWORD_SYNONYMS[term];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

async function loadChineseBqbCatalog(): Promise<ChineseBqbIndexedItem[]> {
  if (chineseBqbCache && Date.now() - chineseBqbCache.loadedAt < CATALOG_TTL_MS) {
    return chineseBqbCache.items;
  }

  if (chineseBqbLoadPromise) {
    return chineseBqbLoadPromise;
  }

  chineseBqbLoadPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const fetchInit: RequestInit & { cf?: Record<string, unknown> } = {
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Mote-Matrix-Client',
        },
        cf: {
          cacheTtl: 86400,
          cacheEverything: true,
        },
      };
      const res = await fetch(CHINESEBQB_TREE_API_URL, fetchInit);
      clearTimeout(timer);
      if (!res.ok) {
        return chineseBqbCache?.items || [];
      }

      const payload = (await res.json()) as {
        tree?: Array<{ path?: string; type?: string; size?: number }>;
      };
      if (!Array.isArray(payload.tree)) {
        return chineseBqbCache?.items || [];
      }

      const items: ChineseBqbIndexedItem[] = [];
      for (let i = 0; i < payload.tree.length; i++) {
        const entry = payload.tree[i];
        if (!entry || entry.type !== 'blob' || typeof entry.path !== 'string') continue;
        if (!/^\d{3}[^/]+\/[^/]+\.(png|jpe?g|gif|webp)$/i.test(entry.path)) continue;
        if (typeof entry.size === 'number' && entry.size > 6 * 1024 * 1024) continue;

        const rawUrl = encodeRepoPathToRawUrl(entry.path);
        if (!validateAllowedImageUrl(rawUrl)) continue;

        const folder = entry.path.split('/')[0] || '';
        const category = cleanCategoryName(folder);
        const title = extractReadableTitleFromPath(entry.path, category);
        const haystack = `${folder} ${category} ${title}`.toLowerCase();

        items.push({
          id: `cbqb_${i}`,
          title,
          category: category || '精选表情',
          searchHaystack: haystack,
          url: rawUrl,
          mimeType: guessMimeTypeFromUrl(rawUrl),
        });
      }

      if (items.length > 0) {
        chineseBqbCache = { items, loadedAt: Date.now() };
        return items;
      }
    } catch {
      clearTimeout(timer);
    }

    return chineseBqbCache?.items || [];
  })().finally(() => {
    chineseBqbLoadPromise = null;
  });

  return chineseBqbLoadPromise;
}

export async function searchChineseBqb(
  query: string,
  limit: number,
  offset: number,
): Promise<OnlineStickerItem[]> {
  const catalog = await loadChineseBqbCatalog();
  if (catalog.length === 0) return [];

  const terms = expandChineseQuery(query);
  let matched: ChineseBqbIndexedItem[];

  if (terms.length === 0) {
    const step = Math.max(1, Math.floor(catalog.length / Math.max(limit * 3, 60)));
    matched = [];
    for (let i = 0; i < catalog.length && matched.length < limit * 4; i += step) {
      matched.push(catalog[i]);
    }
  } else {
    const primary = query.trim().toLowerCase();
    const scored: Array<{ item: ChineseBqbIndexedItem; score: number }> = [];
    for (const item of catalog) {
      let score = 0;
      if (item.title.toLowerCase().includes(primary)) score += 5;
      if (item.category.toLowerCase().includes(primary)) score += 3;
      for (const term of terms) {
        if (item.searchHaystack.includes(term)) {
          score += 2;
        }
      }
      if (score > 0) {
        scored.push({ item, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    matched = scored.map((s) => s.item);
  }

  return matched.slice(offset, offset + limit).map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    previewUrl: `/api/stickers/fetch?url=${encodeURIComponent(item.url)}`,
    sourceUrl: item.url,
    source: 'chinesebqb',
    mimeType: item.mimeType,
  }));
}

export async function searchKlipy(
  apiKey: string,
  query: string,
  limit: number,
): Promise<OnlineStickerItem[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return [];

  const endpoint = query.trim()
    ? `https://api.klipy.com/v2/search?key=${encodeURIComponent(cleanKey)}&q=${encodeURIComponent(query.trim())}&limit=${limit}&locale=zh_CN`
    : `https://api.klipy.com/v2/featured?key=${encodeURIComponent(cleanKey)}&limit=${limit}&locale=zh_CN`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];

    const json = (await res.json()) as {
      data?: {
        data?: Array<{
          id?: string | number;
          title?: string;
          slug?: string;
          file?: {
            hd?: {
              webp?: { url?: string; width?: number; height?: number };
              gif?: { url?: string; width?: number; height?: number };
            };
            sm?: { webp?: { url?: string }; gif?: { url?: string } };
          };
        }>;
      };
    };

    const list = json.data?.data || [];
    const results: OnlineStickerItem[] = [];
    for (const item of list) {
      const fullAsset = item.file?.hd?.webp || item.file?.hd?.gif;
      const previewAsset = item.file?.sm?.webp || item.file?.sm?.gif || fullAsset;
      const sourceUrl = fullAsset?.url;
      const previewRaw = previewAsset?.url || sourceUrl;
      if (!sourceUrl || !previewRaw) continue;
      if (!validateAllowedImageUrl(sourceUrl) || !validateAllowedImageUrl(previewRaw)) continue;

      results.push({
        id: `klipy_${String(item.id ?? results.length)}`,
        title: (item.title || item.slug || 'GIF').slice(0, 48),
        category: 'KLIPY GIF',
        previewUrl: `/api/stickers/fetch?url=${encodeURIComponent(previewRaw)}`,
        sourceUrl,
        source: 'klipy',
        width: fullAsset?.width,
        height: fullAsset?.height,
        mimeType: guessMimeTypeFromUrl(sourceUrl),
      });
    }
    return results;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function searchGiphy(
  apiKey: string,
  query: string,
  limit: number,
): Promise<OnlineStickerItem[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return [];

  const endpoint = query.trim()
    ? `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(cleanKey)}&q=${encodeURIComponent(query.trim())}&limit=${limit}&rating=g&lang=zh-CN`
    : `https://api.giphy.com/v1/stickers/trending?api_key=${encodeURIComponent(cleanKey)}&limit=${limit}&rating=g`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];

    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        title?: string;
        images?: {
          fixed_width?: { url?: string; webp?: string; width?: string; height?: string };
          downsized?: { url?: string; width?: string; height?: string };
          original?: { url?: string; webp?: string; width?: string; height?: string };
        };
      }>;
    };

    const results: OnlineStickerItem[] = [];
    for (const item of json.data || []) {
      const sourceUrl =
        item.images?.fixed_width?.webp ||
        item.images?.downsized?.url ||
        item.images?.original?.url;
      const previewRaw =
        item.images?.fixed_width?.webp || item.images?.fixed_width?.url || sourceUrl;
      if (!sourceUrl || !previewRaw) continue;
      if (!validateAllowedImageUrl(sourceUrl) || !validateAllowedImageUrl(previewRaw)) continue;

      results.push({
        id: `giphy_${item.id || results.length}`,
        title: (item.title || 'Sticker').slice(0, 48),
        category: 'GIPHY',
        previewUrl: `/api/stickers/fetch?url=${encodeURIComponent(previewRaw)}`,
        sourceUrl,
        source: 'giphy',
        width: Number(item.images?.fixed_width?.width) || undefined,
        height: Number(item.images?.fixed_width?.height) || undefined,
        mimeType: guessMimeTypeFromUrl(sourceUrl),
      });
    }
    return results;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function fetchAllowlistedImage(
  url: URL,
  hopsLeft = 2,
): Promise<{ body: Uint8Array; mimeType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const fetchInit: RequestInit & { cf?: Record<string, unknown> } = {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        Accept: 'image/webp,image/gif,image/png,image/jpeg,*/*;q=0.5',
        'User-Agent': 'Mote-Matrix-Client',
      },
      cf: {
        cacheTtl: 86400,
        cacheEverything: true,
      },
    };
    const upstream = await fetch(url.href, fetchInit);
    clearTimeout(timer);

    if (upstream.status >= 300 && upstream.status < 400 && hopsLeft > 0) {
      const loc = upstream.headers.get('location');
      if (!loc) throw new Error('Invalid redirect');
      const nextUrl = validateAllowedImageUrl(new URL(loc, url).href);
      if (!nextUrl) throw new Error('Blocked redirect host');
      return fetchAllowlistedImage(nextUrl, hopsLeft - 1);
    }

    if (!upstream.ok) {
      throw new Error(`Upstream HTTP ${upstream.status}`);
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_STICKER_BYTES) {
      throw new Error('Image exceeds maximum allowed size');
    }

    const rawMime = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mimeType = ALLOWED_IMAGE_MIME_TYPES.has(rawMime)
      ? rawMime === 'image/jpg'
        ? 'image/jpeg'
        : rawMime
      : guessMimeTypeFromUrl(url.href);

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      throw new Error('Unsupported image MIME type');
    }

    const reader = upstream.body?.getReader();
    if (!reader) {
      const ab = await upstream.arrayBuffer();
      if (ab.byteLength > MAX_STICKER_BYTES) {
        throw new Error('Image exceeds maximum allowed size');
      }
      return { body: new Uint8Array(ab), mimeType };
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_STICKER_BYTES) {
        await reader.cancel();
        throw new Error('Image exceeds maximum allowed size');
      }
      chunks.push(value);
    }

    const combined = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return { body: combined, mimeType };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}
