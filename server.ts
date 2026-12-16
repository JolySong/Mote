import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Strict allowlist of external HTTPS hosts permitted for online sticker proxying (SSRF protection)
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

const MAX_STICKER_BYTES = 8 * 1024 * 1024; // 8 MB

interface OnlineStickerItem {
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

const CHINESEBQB_TREE_API_URL =
  'https://api.github.com/repos/zhaoolee/ChineseBQB/git/trees/master?recursive=1';
const CHINESEBQB_RAW_BASE = 'https://raw.githubusercontent.com/zhaoolee/ChineseBQB/master/';
const CHINESEBQB_DISK_CACHE = path.join(os.tmpdir(), 'mote-chinesebqb-tree-v1.json');

let chineseBqbCache: { items: ChineseBqbIndexedItem[]; loadedAt: number } | null = null;
let chineseBqbLoadPromise: Promise<ChineseBqbIndexedItem[]> | null = null;
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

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
  // Reject raw IPv4 / IPv6 literals outright; only allowlisted domain hostnames are permitted
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || lower.includes(':')) {
    return true;
  }
  return !ALLOWED_IMAGE_HOSTS.has(lower);
}

function validateAllowedImageUrl(rawUrl: string): URL | null {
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

function guessMimeTypeFromUrl(url: string): string {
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

function cleanCategoryName(rawCategory: string): string {
  return rawCategory
    .replace(/^\d+/, '')
    .replace(/BQB$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function readDiskCatalogCache(): { items: ChineseBqbIndexedItem[]; loadedAt: number } | null {
  try {
    if (!fs.existsSync(CHINESEBQB_DISK_CACHE)) return null;
    const raw = fs.readFileSync(CHINESEBQB_DISK_CACHE, 'utf8');
    const parsed = JSON.parse(raw) as { items?: ChineseBqbIndexedItem[]; loadedAt?: number };
    if (
      Array.isArray(parsed.items) &&
      parsed.items.length > 0 &&
      typeof parsed.loadedAt === 'number' &&
      Date.now() - parsed.loadedAt < CATALOG_TTL_MS
    ) {
      return { items: parsed.items, loadedAt: parsed.loadedAt };
    }
  } catch {
    // Ignore stale or malformed cache
  }
  return null;
}

function writeDiskCatalogCache(items: ChineseBqbIndexedItem[], loadedAt: number): void {
  try {
    fs.writeFileSync(CHINESEBQB_DISK_CACHE, JSON.stringify({ items, loadedAt }), 'utf8');
  } catch {
    // Non-fatal if tmpdir is read-only
  }
}

async function loadChineseBqbCatalog(): Promise<ChineseBqbIndexedItem[]> {
  if (chineseBqbCache && Date.now() - chineseBqbCache.loadedAt < CATALOG_TTL_MS) {
    return chineseBqbCache.items;
  }

  const diskCached = readDiskCatalogCache();
  if (diskCached) {
    chineseBqbCache = diskCached;
    return diskCached.items;
  }

  if (chineseBqbLoadPromise) {
    return chineseBqbLoadPromise;
  }

  chineseBqbLoadPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(CHINESEBQB_TREE_API_URL, {
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Mote-Matrix-Client',
        },
      });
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
        // Only index actual sticker folders (000..999*) and skip oversized files (> 6 MB)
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
        const loadedAt = Date.now();
        chineseBqbCache = { items, loadedAt };
        writeDiskCatalogCache(items, loadedAt);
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

async function searchChineseBqb(query: string, limit: number, offset: number): Promise<OnlineStickerItem[]> {
  const catalog = await loadChineseBqbCatalog();
  if (catalog.length === 0) return [];

  const terms = expandChineseQuery(query);
  let matched: ChineseBqbIndexedItem[];

  if (terms.length === 0) {
    // Diverse curated sample across categories when browsing without query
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

async function searchKlipy(query: string, limit: number): Promise<OnlineStickerItem[]> {
  const apiKey = process.env.KLIPY_API_KEY?.trim();
  if (!apiKey) return [];

  const endpoint = query.trim()
    ? `https://api.klipy.com/v2/search?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query.trim())}&limit=${limit}&locale=zh_CN`
    : `https://api.klipy.com/v2/featured?key=${encodeURIComponent(apiKey)}&limit=${limit}&locale=zh_CN`;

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
            hd?: { webp?: { url?: string; width?: number; height?: number }; gif?: { url?: string; width?: number; height?: number } };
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

async function searchGiphy(query: string, limit: number): Promise<OnlineStickerItem[]> {
  const apiKey = process.env.GIPHY_API_KEY?.trim();
  if (!apiKey) return [];

  const endpoint = query.trim()
    ? `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query.trim())}&limit=${limit}&rating=g&lang=zh-CN`
    : `https://api.giphy.com/v1/stickers/trending?api_key=${encodeURIComponent(apiKey)}&limit=${limit}&rating=g`;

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
      const previewRaw = item.images?.fixed_width?.webp || item.images?.fixed_width?.url || sourceUrl;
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

async function fetchAllowlistedImage(url: URL, hopsLeft = 2): Promise<{ buffer: Buffer; mimeType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(url.href, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        Accept: 'image/webp,image/gif,image/png,image/jpeg,*/*;q=0.5',
      },
    });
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
      return { buffer: Buffer.from(ab), mimeType };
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

    return { buffer: Buffer.concat(chunks), mimeType };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Online sticker/GIF search endpoint
  app.get('/api/stickers/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
    const rawSource = typeof req.query.source === 'string' ? req.query.source : 'chinesebqb';
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 48) : 24;
    const offset = Number.isFinite(rawOffset) ? Math.max(Math.floor(rawOffset), 0) : 0;

    const availableSources: Array<'chinesebqb' | 'klipy' | 'giphy'> = ['chinesebqb'];
    if (process.env.KLIPY_API_KEY?.trim()) availableSources.push('klipy');
    if (process.env.GIPHY_API_KEY?.trim()) availableSources.push('giphy');

    try {
      let items: OnlineStickerItem[] = [];
      if (rawSource === 'klipy' && availableSources.includes('klipy')) {
        items = await searchKlipy(rawQuery, limit);
      } else if (rawSource === 'giphy' && availableSources.includes('giphy')) {
        items = await searchGiphy(rawQuery, limit);
      } else {
        items = await searchChineseBqb(rawQuery, limit, offset);
      }

      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({
        items,
        source: availableSources.includes(rawSource as 'chinesebqb' | 'klipy' | 'giphy')
          ? rawSource
          : 'chinesebqb',
        availableSources,
      });
    } catch {
      res.status(502).json({
        error: 'Failed to search online stickers',
        items: [],
        availableSources,
      });
    }
  });

  // Allowlisted image fetch proxy (solves CORS when previewing or re-uploading online stickers to Matrix)
  app.get('/api/stickers/fetch', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const validatedUrl = validateAllowedImageUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: 'Invalid or disallowed image URL' });
      return;
    }

    try {
      const { buffer, mimeType } = await fetchAllowlistedImage(validatedUrl);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'Unable to fetch sticker image' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'version.json' ||
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
