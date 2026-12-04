const DRAFT_STORAGE_PREFIX = 'cw_drafts_v1_';

type DraftMap = Record<string, string>;

const draftListeners = new Set<() => void>();

function storageKey(userId: string): string {
  return `${DRAFT_STORAGE_PREFIX}${userId}`;
}

export function readAllDrafts(userId?: string): DraftMap {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as DraftMap) : {};
  } catch {
    return {};
  }
}

export function readRoomDraft(userId: string | undefined, roomId: string | undefined): string {
  if (!userId || !roomId) return '';
  return readAllDrafts(userId)[roomId] || '';
}

export function saveRoomDraft(userId: string | undefined, roomId: string | undefined, text: string): void {
  if (!userId || !roomId) return;
  try {
    const drafts = readAllDrafts(userId);
    const trimmed = text.trim();
    if (!trimmed) {
      if (!(roomId in drafts)) return;
      delete drafts[roomId];
    } else {
      if (drafts[roomId] === text) return;
      drafts[roomId] = text;
    }
    localStorage.setItem(storageKey(userId), JSON.stringify(drafts));
    draftListeners.forEach((fn) => fn());
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAllDrafts(userId?: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(storageKey(userId));
    draftListeners.forEach((fn) => fn());
  } catch {
    // Ignore storage errors
  }
}

export function subscribeDrafts(listener: () => void): () => void {
  draftListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith(DRAFT_STORAGE_PREFIX)) {
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    draftListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
