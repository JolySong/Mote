import { useEffect, useState } from 'react';
import type { MatrixSession } from '../types';
import { resolveAuthenticatedMediaUrl } from '../api/matrix';

interface UseAuthenticatedMediaOptions {
  thumbnail?: { width: number; height: number; method?: 'crop' | 'scale' };
  fallbackUrl?: string;
}

export function useAuthenticatedMedia(
  session: MatrixSession | null,
  mxcUrl?: string,
  options?: UseAuthenticatedMediaOptions,
) {
  const [url, setUrl] = useState<string | null>(options?.fallbackUrl || null);
  const [loading, setLoading] = useState<boolean>(Boolean(mxcUrl && !options?.fallbackUrl));
  const [error, setError] = useState<boolean>(false);

  const thumbW = options?.thumbnail?.width;
  const thumbH = options?.thumbnail?.height;
  const thumbMethod = options?.thumbnail?.method;

  useEffect(() => {
    if (options?.fallbackUrl && !mxcUrl) {
      setUrl(options.fallbackUrl);
      setLoading(false);
      setError(false);
      return;
    }

    if (!session || !mxcUrl) {
      setUrl(options?.fallbackUrl || null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);

    const thumbOpts =
      thumbW && thumbH ? { width: thumbW, height: thumbH, method: thumbMethod } : undefined;

    resolveAuthenticatedMediaUrl(session, mxcUrl, thumbOpts)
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
  }, [session, mxcUrl, options?.fallbackUrl, thumbW, thumbH, thumbMethod]);

  return { url, loading, error };
}
