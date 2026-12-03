import type { AccentConfig, AccentPresetId } from '../types';

export interface AccentPresetOption {
  id: Exclude<AccentPresetId, 'custom'>;
  hex: string;
}

export const ACCENT_PRESETS: AccentPresetOption[] = [
  { id: 'teal', hex: '#0F766E' },
  { id: 'cobalt', hex: '#2563EB' },
  { id: 'amber', hex: '#C25E28' },
];

export const DEFAULT_ACCENT_CONFIG: AccentConfig = {
  preset: 'teal',
  customHex: '#0F766E',
};

export interface GeneratedAccentPalette {
  baseHex: string;
  shades: Record<'50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950', string>;
  ownBubbleLight: string;
  ownBubbleDark: string;
  secondaryDotLight: string;
  secondaryDotDark: string;
}

export function normalizeHex(input: string, fallback = '#0F766E'): string {
  const clean = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const expanded = clean
      .split('')
      .map((c) => `${c}${c}`)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return fallback;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }
  return { h: (h * 60) % 360, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toByte = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

export function resolveAccentHex(config: AccentConfig): string {
  if (config.preset === 'custom') {
    return normalizeHex(config.customHex, DEFAULT_ACCENT_CONFIG.customHex);
  }
  const found = ACCENT_PRESETS.find((p) => p.id === config.preset);
  return found ? found.hex : DEFAULT_ACCENT_CONFIG.customHex;
}

/**
 * Generates an accessible 11-shade scale (50..950) plus chat bubble tints
 * from any base hex color while preserving contrast for white text on primary actions.
 */
export function buildAccentPalette(baseHexInput: string): GeneratedAccentPalette {
  const baseHex = normalizeHex(baseHexInput);
  const { h, s } = hexToHsl(baseHex);
  const sat = Math.min(Math.max(s, 12), 86);
  const softSat = Math.min(sat, 58);

  const shades: GeneratedAccentPalette['shades'] = {
    '50': hslToHex(h, Math.min(softSat, 55), 97),
    '100': hslToHex(h, Math.min(softSat, 58), 92),
    '200': hslToHex(h, Math.min(sat, 65), 84),
    '300': hslToHex(h, Math.min(sat, 72), 74),
    '400': hslToHex(h, Math.min(sat, 76), 62),
    '500': hslToHex(h, sat, 50),
    '600': hslToHex(h, sat, 42),
    '700': hslToHex(h, sat, 35),
    '800': hslToHex(h, Math.min(sat, 80), 28),
    '900': hslToHex(h, Math.min(sat, 75), 22),
    '950': hslToHex(h, Math.min(sat, 70), 14),
  };

  return {
    baseHex,
    shades,
    ownBubbleLight: hslToHex(h, Math.min(softSat, 46), 94.5),
    ownBubbleDark: hslToHex(h, Math.min(softSat, 42), 14.5),
    secondaryDotLight: hslToHex((h + 28) % 360, Math.min(sat, 78), 42),
    secondaryDotDark: hslToHex((h + 28) % 360, Math.min(sat, 82), 72),
  };
}

export function applyAccentPaletteToDocument(palette: GeneratedAccentPalette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  for (const [stop, value] of Object.entries(palette.shades)) {
    root.setProperty(`--color-teal-${stop}`, value);
  }
  root.setProperty('--chat-own-bg', palette.ownBubbleLight);
  root.setProperty('--chat-own-bg-dark', palette.ownBubbleDark);
}
