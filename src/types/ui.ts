export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type AccentPresetId = 'teal' | 'cobalt' | 'amber' | 'custom';
export type FontSizeScale = 'sm' | 'md' | 'lg' | 'xl';

export interface AccentConfig {
  preset: AccentPresetId;
  customHex: string;
}

export type Locale = 'zh-CN' | 'en';
export type RoomFilter = 'all' | 'direct' | 'rooms' | 'unread';

export interface LightboxItem {
  src: string;
  alt: string;
  filename: string;
  size?: number;
  width?: number;
  height?: number;
  downloadUrl?: string;
}

export interface ToastMessage {
  id: string;
  tone: 'info' | 'warning' | 'error' | 'success';
  message: string;
}
