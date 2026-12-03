import React, { useId } from 'react';
import { useTheme } from '../../store/themeStore';
import type { ResolvedTheme } from '../../types';
import {
  DEFAULT_ACCENT_CONFIG,
  type GeneratedAccentPalette,
  buildAccentPalette,
} from '../../utils/accentPalette';

const FALLBACK_PALETTE = buildAccentPalette(DEFAULT_ACCENT_CONFIG.customHex);

/**
 * Generates a theme-adaptive and accent-adaptive SVG string of the
 * "Micro-Dust Light-Point" (微尘·光点) instant messaging emblem.
 */
export function buildBrandIconSvg(
  theme: ResolvedTheme,
  palette: GeneratedAccentPalette = FALLBACK_PALETTE,
  idPrefix = 'mote',
): string {
  const isDark = theme === 'dark';
  const s = palette.shades;

  const bgStart = isDark ? '#0B141C' : s['50'];
  const bgEnd = isDark ? s['950'] : s['100'];
  const borderStroke = isDark ? s['800'] : s['200'];
  const glowColor = isDark ? s['400'] : s['500'];
  const glowOpacity = isDark ? '0.42' : '0.28';
  const orbitStroke = isDark ? s['300'] : s['700'];
  const coreOuter = isDark ? s['300'] : s['700'];
  const coreMid = isDark ? s['100'] : s['400'];
  const coreInner = isDark ? '#FFFFFF' : s['50'];
  const dustPrimary = isDark ? s['200'] : s['600'];
  const dustSecondary = isDark ? palette.secondaryDotDark : palette.secondaryDotLight;
  const tailStroke = isDark ? s['300'] : s['500'];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="${idPrefix}-bg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${bgStart}"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
    <radialGradient id="${idPrefix}-glow" cx="50%" cy="48%" r="44%">
      <stop offset="0%" stop-color="${glowColor}" stop-opacity="${glowOpacity}"/>
      <stop offset="60%" stop-color="${glowColor}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${idPrefix}-core" cx="46%" cy="44%" r="54%">
      <stop offset="0%" stop-color="${coreInner}"/>
      <stop offset="52%" stop-color="${coreMid}"/>
      <stop offset="100%" stop-color="${coreOuter}"/>
    </radialGradient>
    <linearGradient id="${idPrefix}-arc" x1="14" y1="46" x2="50" y2="18" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${tailStroke}" stop-opacity="0.06"/>
      <stop offset="50%" stop-color="${orbitStroke}" stop-opacity="${isDark ? '0.45' : '0.36'}"/>
      <stop offset="100%" stop-color="${dustSecondary}" stop-opacity="0.1"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#${idPrefix}-bg)" stroke="${borderStroke}" stroke-width="1.5"/>
  <circle cx="32" cy="31" r="24" fill="url(#${idPrefix}-glow)"/>
  <path d="M15 41C19 26 30 17 47 19" stroke="url(#${idPrefix}-arc)" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M19 45C28 49 41 44 48 33" stroke="url(#${idPrefix}-arc)" stroke-width="1.25" stroke-linecap="round" opacity="0.75"/>
  <circle cx="32" cy="31" r="10.5" stroke="${orbitStroke}" stroke-opacity="${isDark ? '0.26' : '0.22'}" stroke-width="1.2"/>
  <circle cx="32" cy="31" r="6.2" fill="url(#${idPrefix}-core)"/>
  <circle cx="30.6" cy="29.6" r="2.1" fill="${coreInner}" opacity="0.92"/>
  <circle cx="19.5" cy="22.5" r="2.1" fill="${dustPrimary}" opacity="${isDark ? '0.88' : '0.78'}"/>
  <circle cx="46.5" cy="20" r="1.7" fill="${dustSecondary}" opacity="${isDark ? '0.9' : '0.8'}"/>
  <circle cx="46" cy="42.5" r="2.3" fill="${dustPrimary}" opacity="${isDark ? '0.72' : '0.65'}"/>
  <circle cx="18" cy="42" r="1.5" fill="${dustSecondary}" opacity="${isDark ? '0.68' : '0.58'}"/>
  <circle cx="38.5" cy="14.5" r="1.15" fill="${dustPrimary}" opacity="0.5"/>
  <circle cx="26.5" cy="47.5" r="1.1" fill="${dustPrimary}" opacity="0.45"/>
</svg>`;
}

export function getBrandFaviconDataUri(
  theme: ResolvedTheme,
  palette: GeneratedAccentPalette = FALLBACK_PALETTE,
): string {
  const svg = buildBrandIconSvg(theme, palette, `fav-${theme}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface BrandIconProps {
  size?: 'sm' | 'md' | 'lg';
}

export const BrandIcon: React.FC<BrandIconProps> = ({ size = 'sm' }) => {
  const { resolvedTheme, accentPalette } = useTheme();
  const uid = useId().replace(/:/g, '');
  const isDark = resolvedTheme === 'dark';
  const dim =
    size === 'lg'
      ? 'h-16 w-16 sm:h-20 sm:w-20'
      : size === 'md'
        ? 'h-10 w-10'
        : 'h-7 w-7';
  const s = accentPalette.shades;

  const bgStart = isDark ? '#0B141C' : s['50'];
  const bgEnd = isDark ? s['950'] : s['100'];
  const borderStroke = isDark ? s['800'] : s['200'];
  const glowColor = isDark ? s['400'] : s['500'];
  const glowOpacity = isDark ? 0.42 : 0.28;
  const orbitStroke = isDark ? s['300'] : s['700'];
  const coreOuter = isDark ? s['300'] : s['700'];
  const coreMid = isDark ? s['100'] : s['400'];
  const coreInner = isDark ? '#FFFFFF' : s['50'];
  const dustPrimary = isDark ? s['200'] : s['600'];
  const dustSecondary = isDark
    ? accentPalette.secondaryDotDark
    : accentPalette.secondaryDotLight;
  const tailStroke = isDark ? s['300'] : s['500'];

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Continuwuity"
      className={`${dim} shrink-0 select-none`}
    >
      <defs>
        <linearGradient
          id={`${uid}-bg`}
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={bgStart} />
          <stop offset="100%" stopColor={bgEnd} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="48%" r="44%">
          <stop offset="0%" stopColor={glowColor} stopOpacity={glowOpacity} />
          <stop offset="60%" stopColor={glowColor} stopOpacity={0.08} />
          <stop offset="100%" stopColor={glowColor} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${uid}-core`} cx="46%" cy="44%" r="54%">
          <stop offset="0%" stopColor={coreInner} />
          <stop offset="52%" stopColor={coreMid} />
          <stop offset="100%" stopColor={coreOuter} />
        </radialGradient>
        <linearGradient
          id={`${uid}-arc`}
          x1="14"
          y1="46"
          x2="50"
          y2="18"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={tailStroke} stopOpacity={0.06} />
          <stop offset="50%" stopColor={orbitStroke} stopOpacity={isDark ? 0.45 : 0.36} />
          <stop offset="100%" stopColor={dustSecondary} stopOpacity={0.1} />
        </linearGradient>
      </defs>

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={`url(#${uid}-bg)`}
        stroke={borderStroke}
        strokeWidth="1.5"
      />
      <circle cx="32" cy="31" r="24" fill={`url(#${uid}-glow)`} />
      <path
        d="M15 41C19 26 30 17 47 19"
        stroke={`url(#${uid}-arc)`}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M19 45C28 49 41 44 48 33"
        stroke={`url(#${uid}-arc)`}
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.75"
      />
      <circle
        cx="32"
        cy="31"
        r="10.5"
        stroke={orbitStroke}
        strokeOpacity={isDark ? 0.26 : 0.22}
        strokeWidth="1.2"
      />
      <circle cx="32" cy="31" r="6.2" fill={`url(#${uid}-core)`} />
      <circle cx="30.6" cy="29.6" r="2.1" fill={coreInner} opacity="0.92" />
      <circle cx="19.5" cy="22.5" r="2.1" fill={dustPrimary} opacity={isDark ? 0.88 : 0.78} />
      <circle cx="46.5" cy="20" r="1.7" fill={dustSecondary} opacity={isDark ? 0.9 : 0.8} />
      <circle cx="46" cy="42.5" r="2.3" fill={dustPrimary} opacity={isDark ? 0.72 : 0.65} />
      <circle cx="18" cy="42" r="1.5" fill={dustSecondary} opacity={isDark ? 0.68 : 0.58} />
      <circle cx="38.5" cy="14.5" r="1.15" fill={dustPrimary} opacity="0.5" />
      <circle cx="26.5" cy="47.5" r="1.1" fill={dustPrimary} opacity="0.45" />
    </svg>
  );
};
