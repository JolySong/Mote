import type { ChatMessage, ChatRoom, MatrixSession } from '../types';

const DB_NAME = 'cw_room_cache_v1';
const STORE_NAME = 'snapshots';
const MAX_MESSAGES_PER_ROOM = 80;

export interface CachedSessionSnapshot {
  key: string;
  nextBatch?: string;
  personalNotesRoomId: string | null;
  rooms: Record<string, ChatRoom>;
  updatedAt: number;
}

function buildCacheKey(session: Pick<MatrixSession, 'homeserverUrl' | 'userId'>): string {
  return `${session.homeserverUrl.replace(/\/+$/, '')}::${session.userId}`;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeMessageForCache(msg: ChatMessage): ChatMessage {
  const { localPreviewUrl: _preview, retryPayload: _retry, ...rest } = msg;
  return {
    ...rest,
    status: rest.status === 'sending' || rest.status === 'uploading' ? 'failed' : rest.status,
  };
}

function sanitizeRoomsForCache(rooms: Record<string, ChatRoom>): Record<string, ChatRoom> {
  const result: Record<string, ChatRoom> = {};
  for (const [roomId, room] of Object.entries(rooms)) {
    const trimmedMessages = room.messages
      .slice(-MAX_MESSAGES_PER_ROOM)
      .map(sanitizeMessageForCache);
    result[roomId] = {
      ...room,
      messages: trimmedMessages,
      typingUserIds: [],
      isLoadingHistory: false,
    };
  }
  return result;
}

export async function readRoomCache(
  session: Pick<MatrixSession, 'homeserverUrl' | 'userId'>,
): Promise<CachedSessionSnapshot | null> {
  const db = await openCacheDb();
  if (!db) return null;

  const key = buildCacheKey(session);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result as CachedSessionSnapshot | undefined;
        if (val && val.rooms && typeof val.rooms === 'object') {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeRoomCache(
  session: Pick<MatrixSession, 'homeserverUrl' | 'userId'>,
  data: {
    nextBatch?: string;
    personalNotesRoomId: string | null;
    rooms: Record<string, ChatRoom>;
  },
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  const snapshot: CachedSessionSnapshot = {
    key: buildCacheKey(session),
    nextBatch: data.nextBatch,
    personalNotesRoomId: data.personalNotesRoomId,
    rooms: sanitizeRoomsForCache(data.rooms),
    updatedAt: Date.now(),
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearRoomCache(
  session: Pick<MatrixSession, 'homeserverUrl' | 'userId'>,
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  const key = buildCacheKey(session);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
