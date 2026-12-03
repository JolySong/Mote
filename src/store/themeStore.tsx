import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AccentConfig, AccentPresetId, FontSizeScale, ResolvedTheme, ThemeMode } from '../types';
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
const FONT_SIZE_STORAGE_KEY = 'continuwuity_font_size_v1';

export interface FontSizeOption {
  id: FontSizeScale;
  rootPx: string;
  chatPx: string;
}

export const FONT_SIZE_OPTIONS: FontSizeOption[] = [
  { id: 'sm', rootPx: '15px', chatPx: '13px' },
  { id: 'md', rootPx: '16px', chatPx: '14.5px' },
  { id: 'lg', rootPx: '17px', chatPx: '16.5px' },
  { id: 'xl', rootPx: '18px', chatPx: '18.5px' },
];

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

function getStoredFontSize(): FontSizeScale {
  try {
    const raw = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'md';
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
  fontSize: FontSizeScale;
  setFontSize: (scale: FontSizeScale) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(getStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [accent, setAccentState] = useState<AccentConfig>(getStoredAccent);
  const [fontSize, setFontSizeState] = useState<FontSizeScale>(getStoredFontSize);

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

  const setFontSize = useCallback((next: FontSizeScale) => {
    setFontSizeState(next);
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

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
    const option =
      FONT_SIZE_OPTIONS.find((item) => item.id === fontSize) || FONT_SIZE_OPTIONS[1];
    document.documentElement.style.fontSize = option.rootPx;
    document.documentElement.style.setProperty('--chat-font-size', option.chatPx);
  }, [fontSize]);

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
      fontSize,
      setFontSize,
    }),
    [
      mode,
      resolvedTheme,
      setMode,
      accent,
      accentPalette,
      setAccentPreset,
      setCustomAccentHex,
      fontSize,
      setFontSize,
    ],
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
