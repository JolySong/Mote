import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AccentConfig, AccentPresetId, ResolvedTheme, ThemeMode } from '../types';
import { getBrandFaviconPngDataUri } from '../components/common/BrandIcon';
import {
  DEFAULT_ACCENT_CONFIG,
  type GeneratedAccentPalette,
  applyAccentPaletteToDocument,
  buildAccentPalette,
  normalizeHex,
  resolveAccentHex,
} from '../utils/accentPalette';

const THEME_STORAGE_KEY = 'continuwuity_theme';
const ACCENT_STORAGE_KEY = 'continuwuity_accent_v1';

function getStoredTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'system' || raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'system';
}

function getStoredAccent(): AccentConfig {
  try {
    const raw = localStorage.getItem(ACCENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AccentConfig>;
      if (
        parsed.preset === 'teal' ||
        parsed.preset === 'cobalt' ||
        parsed.preset === 'amber' ||
        parsed.preset === 'custom'
      ) {
        return {
          preset: parsed.preset,
          customHex: normalizeHex(
            typeof parsed.customHex === 'string'
              ? parsed.customHex
              : DEFAULT_ACCENT_CONFIG.customHex,
          ),
        };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_ACCENT_CONFIG;
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  accent: AccentConfig;
  accentPalette: GeneratedAccentPalette;
  setAccentPreset: (preset: AccentPresetId) => void;
  setCustomAccentHex: (hex: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(getStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [accent, setAccentState] = useState<AccentConfig>(getStoredAccent);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const persistAccent = useCallback((next: AccentConfig) => {
    setAccentState(next);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const setAccentPreset = useCallback(
    (preset: AccentPresetId) => {
      persistAccent({
        preset,
        customHex: accent.customHex,
      });
    },
    [accent.customHex, persistAccent],
  );

  const setCustomAccentHex = useCallback(
    (hex: string) => {
      const clean = normalizeHex(hex, accent.customHex);
      persistAccent({
        preset: 'custom',
        customHex: clean,
      });
    },
    [accent.customHex, persistAccent],
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme: ResolvedTheme = mode === 'system' ? systemTheme : mode;
  const accentHex = resolveAccentHex(accent);
  const accentPalette = useMemo(() => buildAccentPalette(accentHex), [accentHex]);

  useEffect(() => {
    applyAccentPaletteToDocument(accentPalette);
  }, [accentPalette]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');

    // Sync full-bleed opaque PNG favicon & apple-touch-icon (prevents Safari black frame)
    const pngIcon128 = getBrandFaviconPngDataUri(resolvedTheme, accentPalette, 128);
    const isPng = pngIcon128.startsWith('data:image/png');

    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = isPng ? 'image/png' : 'image/svg+xml';
    iconLink.href = pngIcon128;

    let appleTouchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (!appleTouchLink) {
      appleTouchLink = document.createElement('link');
      appleTouchLink.rel = 'apple-touch-icon';
      document.head.appendChild(appleTouchLink);
    }
    appleTouchLink.href = getBrandFaviconPngDataUri(resolvedTheme, accentPalette, 180);

    let themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeColorMeta) {
      themeColorMeta = document.createElement('meta');
      themeColorMeta.name = 'theme-color';
      document.head.appendChild(themeColorMeta);
    }
    themeColorMeta.content = resolvedTheme === 'dark' ? '#090C10' : '#FBFBFD';
  }, [resolvedTheme, accentPalette]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolvedTheme,
      setMode,
      accent,
      accentPalette,
      setAccentPreset,
      setCustomAccentHex,
    }),
    [mode, resolvedTheme, setMode, accent, accentPalette, setAccentPreset, setCustomAccentHex],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
