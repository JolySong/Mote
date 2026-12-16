import type { OnlineStickerItem } from '../types';

interface ChineseBqbClientEntry {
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
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;

let clientCatalogCache: { items: ChineseBqbClientEntry[]; loadedAt: number } | null = null;
let clientCatalogPromise: Promise<ChineseBqbClientEntry[]> | null = null;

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

async function loadClientChineseBqbCatalog(signal?: AbortSignal): Promise<ChineseBqbClientEntry[]> {
  if (clientCatalogCache && Date.now() - clientCatalogCache.loadedAt < CATALOG_TTL_MS) {
    return clientCatalogCache.items;
  }

  if (!clientCatalogPromise) {
    clientCatalogPromise = (async () => {
      const res = await fetch(CHINESEBQB_TREE_API_URL, {
        signal,
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });
      if (!res.ok) {
        throw new Error(`GitHub catalog HTTP ${res.status}`);
      }
      const payload = (await res.json()) as {
        tree?: Array<{ path?: string; type?: string; size?: number }>;
      };
      if (!Array.isArray(payload.tree)) {
        return [];
      }

      const items: ChineseBqbClientEntry[] = [];
      for (let i = 0; i < payload.tree.length; i++) {
        const entry = payload.tree[i];
        if (!entry || entry.type !== 'blob' || typeof entry.path !== 'string') continue;
        if (!/^\d{3}[^/]+\/[^/]+\.(png|jpe?g|gif|webp)$/i.test(entry.path)) continue;
        if (typeof entry.size === 'number' && entry.size > 6 * 1024 * 1024) continue;

        const rawUrl = encodeRepoPathToRawUrl(entry.path);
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
        clientCatalogCache = { items, loadedAt: Date.now() };
      }
      return items;
    })().finally(() => {
      clientCatalogPromise = null;
    });
  }

  return clientCatalogPromise;
}

/**
 * Direct browser fallback when deployed on a static-only host without /api/stickers/* Functions.
 */
export async function searchChineseBqbClientFallback(
  query: string,
  limit = 32,
  signal?: AbortSignal,
): Promise<OnlineStickerItem[]> {
  const catalog = await loadClientChineseBqbCatalog(signal);
  if (catalog.length === 0) return [];

  const terms = expandChineseQuery(query);
  let matched: ChineseBqbClientEntry[];

  if (terms.length === 0) {
    const step = Math.max(1, Math.floor(catalog.length / Math.max(limit * 3, 60)));
    matched = [];
    for (let i = 0; i < catalog.length && matched.length < limit * 4; i += step) {
      matched.push(catalog[i]);
    }
  } else {
    const primary = query.trim().toLowerCase();
    const scored: Array<{ item: ChineseBqbClientEntry; score: number }> = [];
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

  return matched.slice(0, limit).map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    previewUrl: item.url,
    sourceUrl: item.url,
    source: 'chinesebqb',
    mimeType: item.mimeType,
  }));
}
