function parseEnvBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off', ''].includes(normalized)) return false;
  return fallback;
}

export interface PrivacyEnvConfig {
  watermarkEnabled: boolean;
  blurOnUnfocusEnabled: boolean;
  watermarkText: string;
}

export const PRIVACY_CONFIG: PrivacyEnvConfig = {
  watermarkEnabled: parseEnvBoolean(import.meta.env.VITE_WATERMARK_ENABLED, false),
  blurOnUnfocusEnabled: parseEnvBoolean(import.meta.env.VITE_BLUR_ON_UNFOCUS_ENABLED, false),
  watermarkText:
    typeof import.meta.env.VITE_WATERMARK_TEXT === 'string'
      ? import.meta.env.VITE_WATERMARK_TEXT.trim()
      : '',
};
