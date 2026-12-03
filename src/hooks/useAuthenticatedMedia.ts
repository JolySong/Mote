import { useEffect, useState } from 'react';
import type { MatrixEncryptedFile, MatrixSession } from '../types';
import {
  peekCachedAuthenticatedMediaUrl,
  peekCachedEncryptedMediaUrl,
  resolveAuthenticatedMediaUrl,
  resolveEncryptedMediaUrl,
} from '../api/matrix';

interface UseAuthenticatedMediaOptions {
  thumbnail?: { width: number; height: number; method?: 'crop' | 'scale' };
  fallbackUrl?: string;
  encryptedFile?: MatrixEncryptedFile;
  mimeType?: string;
}

export function useAuthenticatedMedia(
  session: MatrixSession | null,
  mxcUrl?: string,
  options?: UseAuthenticatedMediaOptions,
) {
  const encryptedFile = options?.encryptedFile;
  const mimeType = options?.mimeType;
  const fallbackUrl = options?.fallbackUrl;
  const effectiveMxc = encryptedFile?.url || mxcUrl;
  const thumbW = options?.thumbnail?.width;
  const thumbH = options?.thumbnail?.height;
  const thumbMethod = options?.thumbnail?.method;

  const syncCachedUrl =
    session && effectiveMxc
      ? encryptedFile
        ? peekCachedEncryptedMediaUrl(session, encryptedFile, mimeType)
        : peekCachedAuthenticatedMediaUrl(
            session,
            effectiveMxc,
            thumbW && thumbH ? { width: thumbW, height: thumbH, method: thumbMethod } : undefined,
          )
      : null;

  const initialUrl = syncCachedUrl || fallbackUrl || null;
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [loading, setLoading] = useState<boolean>(Boolean(effectiveMxc && !initialUrl));
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    if (syncCachedUrl) {
      setUrl(syncCachedUrl);
      setLoading(false);
      setError(false);
      return;
    }

    if (fallbackUrl && !effectiveMxc) {
      setUrl(fallbackUrl);
      setLoading(false);
      setError(false);
      return;
    }

    if (!session || !effectiveMxc) {
      setUrl(fallbackUrl || null);
      setLoading(false);
      setError(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);

    const thumbOpts =
      thumbW && thumbH ? { width: thumbW, height: thumbH, method: thumbMethod } : undefined;

    const resolver = encryptedFile
      ? resolveEncryptedMediaUrl(session, encryptedFile, mimeType)
      : resolveAuthenticatedMediaUrl(session, effectiveMxc, thumbOpts);

    resolver
      .then((resolved) => {
        if (!cancelled) {
          setUrl(resolved);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    session,
    effectiveMxc,
    encryptedFile,
    mimeType,
    fallbackUrl,
    thumbW,
    thumbH,
    thumbMethod,
    syncCachedUrl,
  ]);

  return { url: syncCachedUrl || url, loading: syncCachedUrl ? false : loading, error };
}
