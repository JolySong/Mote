import { useEffect, useState } from 'react';
import type { MatrixEncryptedFile, MatrixSession } from '../types';
import { resolveAuthenticatedMediaUrl, resolveEncryptedMediaUrl } from '../api/matrix';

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
  const effectiveMxc = encryptedFile?.url || mxcUrl;

  const [url, setUrl] = useState<string | null>(options?.fallbackUrl || null);
  const [loading, setLoading] = useState<boolean>(Boolean(effectiveMxc && !options?.fallbackUrl));
  const [error, setError] = useState<boolean>(false);

  const thumbW = options?.thumbnail?.width;
  const thumbH = options?.thumbnail?.height;
  const thumbMethod = options?.thumbnail?.method;

  useEffect(() => {
    if (options?.fallbackUrl && !effectiveMxc) {
      setUrl(options.fallbackUrl);
      setLoading(false);
      setError(false);
      return;
    }

    if (!session || !effectiveMxc) {
      setUrl(options?.fallbackUrl || null);
      setLoading(false);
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
  }, [session, effectiveMxc, encryptedFile, mimeType, options?.fallbackUrl, thumbW, thumbH, thumbMethod]);

  return { url, loading, error };
}
