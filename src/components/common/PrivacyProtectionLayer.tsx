import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useTheme } from '../../store/themeStore';
import { useI18n } from '../../i18n';
import { formatMatrixLocalpart } from '../../api/matrix';

interface PrivacyProtectionLayerProps {
  userId: string;
  displayName?: string;
  deviceId?: string;
  watermarkEnabled: boolean;
  watermarkCustomText?: string;
  blurOnUnfocusEnabled: boolean;
  onBlurChange?: (blurred: boolean) => void;
}

const TILE_WIDTH = 300;
const TILE_HEIGHT = 190;

function formatWatermarkTimestamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function truncateWatermarkText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function buildWatermarkTileDataUrl(
  primaryLine: string,
  secondaryLine: string,
  isDark: boolean,
): string {
  if (typeof document === 'undefined') return '';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(TILE_WIDTH * dpr);
  canvas.height = Math.round(TILE_HEIGHT * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, TILE_WIDTH, TILE_HEIGHT);
  ctx.save();
  ctx.translate(TILE_WIDTH / 2, TILE_HEIGHT / 2);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const primaryColor = isDark ? 'rgba(226, 232, 240, 0.068)' : 'rgba(15, 23, 42, 0.056)';
  const secondaryColor = isDark ? 'rgba(203, 213, 225, 0.052)' : 'rgba(30, 41, 59, 0.044)';

  ctx.font =
    '600 12px "DM Sans", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = primaryColor;
  ctx.fillText(primaryLine, 0, -9);

  ctx.font =
    '500 10.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = secondaryColor;
  ctx.fillText(secondaryLine, 0, 9);

  ctx.restore();
  return canvas.toDataURL('image/png');
}

export const PrivacyProtectionLayer: React.FC<PrivacyProtectionLayerProps> = ({
  userId,
  displayName,
  deviceId,
  watermarkEnabled,
  watermarkCustomText,
  blurOnUnfocusEnabled,
  onBlurChange,
}) => {
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();

  const [timestamp, setTimestamp] = useState<string>(() => formatWatermarkTimestamp(new Date()));
  const [guardRevision, setGuardRevision] = useState(0);
  const [isShielded, setIsShielded] = useState(false);

  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const printScreenTimerRef = useRef<number | null>(null);
  const printScreenLockRef = useRef(false);

  // Refresh dynamic watermark minute stamp every 30s while enabled
  useEffect(() => {
    if (!watermarkEnabled) return;
    setTimestamp(formatWatermarkTimestamp(new Date()));
    const id = window.setInterval(() => {
      const next = formatWatermarkTimestamp(new Date());
      setTimestamp((prev) => (prev === next ? prev : next));
    }, 30_000);
    return () => window.clearInterval(id);
  }, [watermarkEnabled]);

  const watermarkDataUrl = useMemo(() => {
    if (!watermarkEnabled) return '';
    const localpart = formatMatrixLocalpart(userId);
    const trimmedName = displayName?.trim();
    const rawIdentity =
      trimmedName && trimmedName.toLowerCase() !== localpart.toLowerCase()
        ? `${trimmedName} · ${userId}`
        : userId;
    const rawPrimary = watermarkCustomText
      ? `${watermarkCustomText} · ${rawIdentity}`
      : rawIdentity;
    const primaryLine = truncateWatermarkText(rawPrimary, 40);
    const shortDevice = deviceId ? deviceId.slice(0, 8) : '';
    const secondaryLine = shortDevice ? `${shortDevice} · ${timestamp}` : timestamp;
    return buildWatermarkTileDataUrl(primaryLine, secondaryLine, resolvedTheme === 'dark');
  }, [watermarkEnabled, watermarkCustomText, userId, displayName, deviceId, timestamp, resolvedTheme]);

  // Lightweight self-healing guard: remounts watermark if removed or style-tampered via DevTools
  useEffect(() => {
    if (!watermarkEnabled || !watermarkDataUrl) return;
    const el = watermarkRef.current;
    if (!el || typeof MutationObserver === 'undefined') return;

    let remountQueued = false;
    const scheduleRemount = () => {
      if (remountQueued) return;
      remountQueued = true;
      window.requestAnimationFrame(() => {
        setGuardRevision((prev) => prev + 1);
      });
    };

    const bodyObserver = new MutationObserver(() => {
      if (!document.body.contains(el)) {
        scheduleRemount();
      }
    });
    bodyObserver.observe(document.body, { childList: true });

    const attrObserver = new MutationObserver(() => {
      scheduleRemount();
    });
    attrObserver.observe(el, {
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });

    return () => {
      bodyObserver.disconnect();
      attrObserver.disconnect();
    };
  }, [watermarkEnabled, watermarkDataUrl, guardRevision]);

  const clearPrintScreenLock = useCallback(() => {
    printScreenLockRef.current = false;
    if (printScreenTimerRef.current !== null) {
      window.clearTimeout(printScreenTimerRef.current);
      printScreenTimerRef.current = null;
    }
  }, []);

  const handleResume = useCallback(() => {
    clearPrintScreenLock();
    setIsShielded(false);
  }, [clearPrintScreenLock]);

  // Sync print-blocking attribute and intercept Ctrl/Cmd + P when either privacy mode is active
  useEffect(() => {
    const active = watermarkEnabled || blurOnUnfocusEnabled;
    if (active) {
      document.documentElement.setAttribute('data-privacy-print-block', 'true');
    } else {
      document.documentElement.removeAttribute('data-privacy-print-block');
    }
    if (!active) return;
    const onPrintShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onPrintShortcut);
    return () => {
      window.removeEventListener('keydown', onPrintShortcut);
      document.documentElement.removeAttribute('data-privacy-print-block');
    };
  }, [watermarkEnabled, blurOnUnfocusEnabled]);

  // Auto-blur shield when window loses focus, tab becomes hidden, or PrintScreen is pressed
  useEffect(() => {
    if (!blurOnUnfocusEnabled) {
      clearPrintScreenLock();
      setIsShielded(false);
      return;
    }

    const activateShield = () => setIsShielded(true);
    const tryRestore = () => {
      if (printScreenLockRef.current) return;
      if (!document.hidden && document.hasFocus()) {
        setIsShielded(false);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        setIsShielded(true);
      } else {
        tryRestore();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        printScreenLockRef.current = true;
        setIsShielded(true);
        if (printScreenTimerRef.current !== null) {
          window.clearTimeout(printScreenTimerRef.current);
        }
        printScreenTimerRef.current = window.setTimeout(() => {
          printScreenLockRef.current = false;
          printScreenTimerRef.current = null;
          if (!document.hidden && document.hasFocus()) {
            setIsShielded(false);
          }
        }, 2500);
      }
    };

    window.addEventListener('blur', activateShield);
    window.addEventListener('focus', tryRestore);
    window.addEventListener('beforeprint', activateShield);
    window.addEventListener('afterprint', tryRestore);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (document.hidden || !document.hasFocus()) {
      setIsShielded(true);
    }

    return () => {
      clearPrintScreenLock();
      window.removeEventListener('blur', activateShield);
      window.removeEventListener('focus', tryRestore);
      window.removeEventListener('beforeprint', activateShield);
      window.removeEventListener('afterprint', tryRestore);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [blurOnUnfocusEnabled, clearPrintScreenLock]);

  useEffect(() => {
    onBlurChange?.(isShielded);
  }, [isShielded, onBlurChange]);

  useEffect(() => {
    return () => {
      onBlurChange?.(false);
    };
  }, [onBlurChange]);

  if (typeof document === 'undefined') return null;

  return (
    <>
      {watermarkEnabled &&
        watermarkDataUrl &&
        createPortal(
          <div
            key={guardRevision}
            ref={watermarkRef}
            aria-hidden="true"
            className="fixed inset-0 z-[150] pointer-events-none select-none overflow-hidden"
            style={{
              backgroundImage: `url("${watermarkDataUrl}")`,
              backgroundRepeat: 'repeat',
              backgroundSize: `${TILE_WIDTH}px ${TILE_HEIGHT}px`,
            }}
          />,
          document.body,
        )}

      {blurOnUnfocusEnabled &&
        isShielded &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            onClick={handleResume}
            className="fixed inset-0 z-[200] bg-slate-100/72 dark:bg-[#0B0F14]/82 backdrop-blur-2xl flex items-center justify-center p-6 select-none cursor-pointer"
          >
            <div
              onClick={(e) => {
                e.stopPropagation();
                handleResume();
              }}
              className="w-full max-w-sm rounded-3xl bg-white/92 dark:bg-[#131922]/92 border border-slate-200/80 dark:border-white/[0.1] shadow-[0_24px_70px_-16px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_80px_-16px_rgba(0,0,0,0.68)] px-6 py-7 text-center space-y-4"
            >
              <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                <EyeOff className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  {t.privacy.shieldTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.privacy.shieldHint}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResume}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.privacy.shieldResumeButton}</span>
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
