import type {
  MatrixEncryptedFile,
  MatrixMediaInfo,
  MatrixMsgType,
  MatrixSession,
  PendingAttachment,
} from '../../types';
import { MatrixApiError } from './client';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_ATTACHMENTS_PER_SEND = 6;

export interface ParsedMxc {
  serverName: string;
  mediaId: string;
}

export function parseMxcUrl(mxcUrl?: string): ParsedMxc | null {
  if (!mxcUrl || !mxcUrl.startsWith('mxc://')) return null;
  const withoutScheme = mxcUrl.slice('mxc://'.length);
  const slashIdx = withoutScheme.indexOf('/');
  if (slashIdx <= 0 || slashIdx === withoutScheme.length - 1) return null;
  const serverName = withoutScheme.slice(0, slashIdx);
  const mediaId = withoutScheme.slice(slashIdx + 1).split('?')[0];
  if (!serverName || !mediaId) return null;
  return { serverName, mediaId };
}

export function classifyFileKind(file: File): PendingAttachment['kind'] {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';

  const name = (file.name || '').toLowerCase();
  if (/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/.test(name)) return 'image';
  if (/\.(mp4|webm|mov|mkv|m4v)$/.test(name)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(name)) return 'audio';
  return 'file';
}

export function kindToMatrixMsgType(kind: PendingAttachment['kind']): MatrixMsgType {
  switch (kind) {
    case 'image':
      return 'm.image';
    case 'video':
      return 'm.video';
    case 'audio':
      return 'm.audio';
    default:
      return 'm.file';
  }
}

export function buildMediaInfoFromAttachment(att: PendingAttachment): MatrixMediaInfo {
  return {
    mimetype: att.file.type || 'application/octet-stream',
    size: att.file.size,
    w: att.width,
    h: att.height,
    duration: att.duration ? Math.round(att.duration * 1000) : undefined,
  };
}

export function inspectMediaMetadata(
  file: File,
  kind: PendingAttachment['kind'],
  previewUrl?: string,
): Promise<{ width?: number; height?: number; duration?: number }> {
  if (!previewUrl) return Promise.resolve({});

  if (kind === 'image') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({});
      img.src = previewUrl;
    });
  }

  if (kind === 'video') {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () =>
        resolve({
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          duration: Number.isFinite(video.duration) ? video.duration : undefined,
        });
      video.onerror = () => resolve({});
      video.src = previewUrl;
    });
  }

  return Promise.resolve({});
}

/**
 * Uploads media to Continuwuity / Matrix via XMLHttpRequest to expose real progress updates.
 */
export function uploadMediaWithProgress(
  session: MatrixSession,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ content_uri: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `${session.homeserverUrl.replace(/\/+$/, '')}/_matrix/media/v3/upload?filename=${encodeURIComponent(file.name)}`;

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${session.accessToken}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { content_uri?: string };
          if (data.content_uri) {
            onProgress?.(100);
            resolve({ content_uri: data.content_uri });
            return;
          }
          reject(new MatrixApiError('Upload succeeded without content_uri', xhr.status));
        } catch {
          reject(new MatrixApiError('Invalid upload response JSON', xhr.status));
        }
      } else {
        let message = `Upload failed (HTTP ${xhr.status})`;
        let errcode: string | undefined;
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string; errcode?: string };
          if (parsed.error) message = parsed.error;
          errcode = parsed.errcode;
        } catch {
          // ignore
        }
        reject(new MatrixApiError(message, xhr.status, errcode));
      }
    };

    xhr.onerror = () => {
      reject(new MatrixApiError('Network error during file upload', 0));
    };

    xhr.send(file);
  });
}

// LRU ObjectURL cache for authenticated Matrix media downloads (v1.11 + v3 fallback)
const MAX_MEDIA_CACHE = 260;
const mediaObjectUrlCache = new Map<string, string>();
const inFlightMedia = new Map<string, Promise<string>>();

function buildMediaCacheKey(
  homeserverUrl: string,
  mxcUrl: string,
  thumbnail?: { width: number; height: number; method?: 'crop' | 'scale' },
): string {
  return thumbnail
    ? `${homeserverUrl}|${mxcUrl}|${thumbnail.width}x${thumbnail.height}|${thumbnail.method || 'scale'}`
    : `${homeserverUrl}|${mxcUrl}|full`;
}

function buildEncryptedMediaCacheKey(
  homeserverUrl: string,
  encryptedFile: MatrixEncryptedFile,
  mimeType?: string,
): string {
  const hashPart = encryptedFile.hashes?.sha256 || encryptedFile.iv;
  return `${homeserverUrl}|enc|${encryptedFile.url}|${hashPart}|${mimeType || ''}`;
}

export function peekCachedAuthenticatedMediaUrl(
  session: MatrixSession | null,
  mxcUrl?: string,
  thumbnail?: { width: number; height: number; method?: 'crop' | 'scale' },
): string | null {
  if (!session || !mxcUrl) return null;
  const cacheKey = buildMediaCacheKey(session.homeserverUrl, mxcUrl, thumbnail);
  return mediaObjectUrlCache.get(cacheKey) || null;
}

export function peekCachedEncryptedMediaUrl(
  session: MatrixSession | null,
  encryptedFile?: MatrixEncryptedFile,
  mimeType?: string,
): string | null {
  if (!session || !encryptedFile) return null;
  const cacheKey = buildEncryptedMediaCacheKey(session.homeserverUrl, encryptedFile, mimeType);
  return mediaObjectUrlCache.get(cacheKey) || null;
}

export function clearMediaObjectUrlCache(): void {
  for (const url of mediaObjectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  mediaObjectUrlCache.clear();
  inFlightMedia.clear();
}

export async function resolveAuthenticatedMediaUrl(
  session: MatrixSession,
  mxcUrl: string,
  thumbnail?: { width: number; height: number; method?: 'crop' | 'scale' },
): Promise<string> {
  const parsed = parseMxcUrl(mxcUrl);
  if (!parsed) {
    throw new Error('Invalid MXC URI');
  }

  const cacheKey = buildMediaCacheKey(session.homeserverUrl, mxcUrl, thumbnail);

  const cached = mediaObjectUrlCache.get(cacheKey);
  if (cached) {
    // Refresh LRU position
    mediaObjectUrlCache.delete(cacheKey);
    mediaObjectUrlCache.set(cacheKey, cached);
    return cached;
  }

  const pending = inFlightMedia.get(cacheKey);
  if (pending) return pending;

  const task = (async () => {
    const base = session.homeserverUrl.replace(/\/+$/, '');
    const serverEnc = encodeURIComponent(parsed.serverName);
    const mediaEnc = encodeURIComponent(parsed.mediaId);

    const buildPaths = (prefix: string): string => {
      if (thumbnail) {
        const params = new URLSearchParams({
          width: String(thumbnail.width),
          height: String(thumbnail.height),
          method: thumbnail.method || 'scale',
        });
        return `${base}${prefix}/thumbnail/${serverEnc}/${mediaEnc}?${params.toString()}`;
      }
      return `${base}${prefix}/download/${serverEnc}/${mediaEnc}`;
    };

    const candidateUrls = session.supportsAuthenticatedMedia
      ? [buildPaths('/_matrix/client/v1/media'), buildPaths('/_matrix/media/v3')]
      : [buildPaths('/_matrix/media/v3'), buildPaths('/_matrix/client/v1/media')];

    let blob: Blob | null = null;
    let lastError: Error | null = null;

    for (const url of candidateUrls) {
      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (res.ok) {
          blob = await res.blob();
          break;
        }
        lastError = new Error(`HTTP ${res.status}`);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Media fetch failed');
      }
    }

    if (!blob) {
      throw lastError || new Error('Media download failed');
    }

    const objectUrl = URL.createObjectURL(blob);
    if (mediaObjectUrlCache.size >= MAX_MEDIA_CACHE) {
      const oldestKey = mediaObjectUrlCache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = mediaObjectUrlCache.get(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        mediaObjectUrlCache.delete(oldestKey);
      }
    }
    mediaObjectUrlCache.set(cacheKey, objectUrl);
    return objectUrl;
  })();

  inFlightMedia.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightMedia.delete(cacheKey);
  }
}

/**
 * Downloads an encrypted Matrix attachment (`content.file`), decrypts it with
 * @matrix-org/matrix-sdk-crypto-wasm (AES-256-CTR + SHA-256 integrity check),
 * and caches the resulting plaintext Blob ObjectURL.
 */
export async function resolveEncryptedMediaUrl(
  session: MatrixSession,
  encryptedFile: MatrixEncryptedFile,
  mimeType?: string,
): Promise<string> {
  const parsed = parseMxcUrl(encryptedFile.url);
  if (!parsed) {
    throw new Error('Invalid encrypted MXC URI');
  }

  const cacheKey = buildEncryptedMediaCacheKey(session.homeserverUrl, encryptedFile, mimeType);

  const cached = mediaObjectUrlCache.get(cacheKey);
  if (cached) {
    mediaObjectUrlCache.delete(cacheKey);
    mediaObjectUrlCache.set(cacheKey, cached);
    return cached;
  }

  const pending = inFlightMedia.get(cacheKey);
  if (pending) return pending;

  const task = (async () => {
    const base = session.homeserverUrl.replace(/\/+$/, '');
    const serverEnc = encodeURIComponent(parsed.serverName);
    const mediaEnc = encodeURIComponent(parsed.mediaId);

    const candidateUrls = session.supportsAuthenticatedMedia
      ? [
          `${base}/_matrix/client/v1/media/download/${serverEnc}/${mediaEnc}`,
          `${base}/_matrix/media/v3/download/${serverEnc}/${mediaEnc}`,
        ]
      : [
          `${base}/_matrix/media/v3/download/${serverEnc}/${mediaEnc}`,
          `${base}/_matrix/client/v1/media/download/${serverEnc}/${mediaEnc}`,
        ];

    let cipherBytes: Uint8Array | null = null;
    let lastError: Error | null = null;

    for (const url of candidateUrls) {
      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (res.ok) {
          cipherBytes = new Uint8Array(await res.arrayBuffer());
          break;
        }
        lastError = new Error(`HTTP ${res.status}`);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Encrypted media fetch failed');
      }
    }

    if (!cipherBytes) {
      throw lastError || new Error('Encrypted media download failed');
    }

    const { decryptMediaAttachmentBytes } = await import('./crypto');
    const plainBytes = await decryptMediaAttachmentBytes(cipherBytes, encryptedFile);
    const ownedBuffer = new Uint8Array(plainBytes.byteLength);
    ownedBuffer.set(plainBytes);
    const blob = new Blob([ownedBuffer], { type: mimeType || 'application/octet-stream' });
    const objectUrl = URL.createObjectURL(blob);

    if (mediaObjectUrlCache.size >= MAX_MEDIA_CACHE) {
      const oldestKey = mediaObjectUrlCache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = mediaObjectUrlCache.get(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        mediaObjectUrlCache.delete(oldestKey);
      }
    }
    mediaObjectUrlCache.set(cacheKey, objectUrl);
    return objectUrl;
  })();

  inFlightMedia.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightMedia.delete(cacheKey);
  }
}
