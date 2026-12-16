import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

interface VersionManifest {
  version?: string;
  builtAt?: string;
}

const CURRENT_APP_VERSION =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim() ? __APP_VERSION__.trim() : 'dev';

const POLL_INTERVAL_MS = 3 * 60 * 1000; // Check every 3 minutes
const MIN_CHECK_GAP_MS = 30 * 1000; // Throttle focus/visibility re-checks to at most once per 30s
const INITIAL_CHECK_DELAY_MS = 4 * 1000;

export interface AppVersionState {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  isUpdating: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export function useAppVersionCheck(): AppVersionState {
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef(0);
  const inFlightRef = useRef(false);

  const checkForUpdate = useCallback(async (force = false) => {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < MIN_CHECK_GAP_MS) return;
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    lastCheckAtRef.current = now;

    try {
      // Ask the browser to check sw.js in parallel so waiting SW is ready when user clicks Update
      if (swRegRef.current) {
        void swRegRef.current.update().catch(() => {
          // Non-fatal
        });
      }

      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) return;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) return;

      const data = (await res.json()) as VersionManifest;
      const remoteVersion = typeof data.version === 'string' ? data.version.trim() : '';

      if (remoteVersion && remoteVersion !== CURRENT_APP_VERSION) {
        setLatestVersion(remoteVersion);
      }
    } catch {
      // Ignore transient offline or network failures
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  // Register PWA service worker once in prompt mode so updates never disrupt active sessions
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setSwNeedRefresh(true);
        // Also fetch version.json so the UI can display the incoming version tag if available
        void checkForUpdate(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegRef.current = registration;
        }
      },
    });

    updateSwRef.current = updateSW;
  }, [checkForUpdate]);

  // Periodic + visibility/focus/online version comparison
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdate(true);
    }, INITIAL_CHECK_DELAY_MS);

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void checkForUpdate(false);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (!document.hidden) {
        void checkForUpdate(false);
      }
    };

    const handleFocus = () => {
      void checkForUpdate(false);
    };

    const handleOnline = () => {
      void checkForUpdate(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdate]);

  const updateKey = latestVersion || (swNeedRefresh ? 'sw-waiting' : null);
  const hasUpdate = Boolean(updateKey && dismissedKey !== updateKey);

  const dismissUpdate = useCallback(() => {
    if (updateKey) {
      setDismissedKey(updateKey);
    }
  }, [updateKey]);

  // Reload to the new version while keeping localStorage session & IndexedDB cache completely untouched
  const applyUpdate = useCallback(async () => {
    if (isUpdating) return;
    setIsUpdating(true);

    let reloaded = false;
    const triggerReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    try {
      // Ensure we check for any newly deployed SW first
      if (swRegRef.current) {
        await swRegRef.current.update().catch(() => {});
      }

      if ('serviceWorker' in navigator) {
        const onControllerChange = () => {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          triggerReload();
        };
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

        const waitingWorker = swRegRef.current?.waiting;
        if (waitingWorker && updateSwRef.current) {
          await updateSwRef.current(true).catch(() => {});
        } else if (swNeedRefresh && updateSwRef.current) {
          await updateSwRef.current(true).catch(() => {});
        } else {
          // New version detected via version.json before a new SW finished installing:
          // clear stale Workbox precache entries (never touching localStorage/IndexedDB) and reload cleanly
          if ('caches' in window) {
            const keys = await caches.keys().catch(() => [] as string[]);
            await Promise.all(
              keys
                .filter((key) => key.includes('workbox-precache'))
                .map((key) => caches.delete(key).catch(() => false)),
            );
          }
          if (swRegRef.current) {
            await swRegRef.current.unregister().catch(() => false);
          }
          triggerReload();
          return;
        }
      }
    } catch {
      // Fallback to standard reload below
    }

    // Safety fallback if controllerchange didn't fire within 1.2s
    window.setTimeout(triggerReload, 1200);
  }, [isUpdating, swNeedRefresh]);

  return {
    currentVersion: CURRENT_APP_VERSION,
    latestVersion,
    hasUpdate,
    isUpdating,
    applyUpdate,
    dismissUpdate,
  };
}
