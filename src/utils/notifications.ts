/**
 * Cross-platform browser notification utility compatible with Windows (Chrome, Edge, Firefox)
 * and macOS (Safari, Chrome, Edge, Firefox).
 */

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';
export type DesktopPlatform = 'mac' | 'windows' | 'other';

const NOTIFICATIONS_ENABLED_KEY = 'continuwuity_notifications_enabled_v1';

const activeRoomNotifications = new Map<string, Notification>();

export function detectDesktopPlatform(): DesktopPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';
  const combined = `${platform} ${ua}`.toLowerCase();
  if (combined.includes('mac')) return 'mac';
  if (combined.includes('win')) return 'windows';
  return 'other';
}

export function isNotificationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (!('Notification' in window)) return false;
  // Browsers on macOS/Windows require a secure context (HTTPS or localhost)
  if ('isSecureContext' in window && !window.isSecureContext) return false;
  return true;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const perm = window.Notification.permission;
    if (perm === 'granted' || perm === 'denied' || perm === 'default') {
      return perm;
    }
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export function readNotificationsEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveNotificationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Requests browser notification permission inside a user gesture handler.
 * Supports both modern Promise-based APIs (Chrome/Edge/Firefox/Safari 16+)
 * and legacy callback-based Safari APIs.
 */
export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';

  const current = getNotificationPermission();
  if (current === 'granted' || current === 'denied') {
    return current;
  }

  return new Promise<NotificationPermissionState>((resolve) => {
    let settled = false;
    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      if (result === 'granted' || result === 'denied' || result === 'default') {
        resolve(result);
      } else {
        resolve(getNotificationPermission());
      }
    };

    try {
      const maybePromise = window.Notification.requestPermission((legacyResult) => {
        finish(legacyResult);
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(
          (res) => finish(res),
          () => finish(getNotificationPermission()),
        );
      }
    } catch {
      finish(getNotificationPermission());
    }
  });
}

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  roomId?: string;
  tag?: string;
  onClick?: () => void;
}

/**
 * Displays a native OS notification via the Web Notifications API.
 * Replaces any lingering notification for the same room cleanly without using
 * Safari-incompatible options such as `renotify`.
 */
export function showBrowserNotification(payload: BrowserNotificationPayload): Notification | null {
  if (getNotificationPermission() !== 'granted') return null;

  if (payload.roomId) {
    closeRoomNotifications(payload.roomId);
  }

  const options: NotificationOptions = {
    body: payload.body,
    silent: false,
  };
  if (payload.icon) {
    options.icon = payload.icon;
  }
  if (payload.tag) {
    options.tag = payload.tag;
  }

  let notif: Notification | null = null;
  try {
    notif = new window.Notification(payload.title, options);
  } catch {
    // Fallback for stricter browser implementations that reject icon/tag/silent options
    try {
      notif = new window.Notification(payload.title, { body: payload.body });
    } catch {
      return null;
    }
  }

  if (payload.roomId) {
    activeRoomNotifications.set(payload.roomId, notif);
  }

  notif.onclick = () => {
    try {
      window.focus();
    } catch {
      // Ignore focus restrictions
    }
    payload.onClick?.();
    try {
      notif?.close();
    } catch {
      // Ignore close failures
    }
  };

  notif.onclose = () => {
    if (payload.roomId && activeRoomNotifications.get(payload.roomId) === notif) {
      activeRoomNotifications.delete(payload.roomId);
    }
  };

  return notif;
}

export function closeRoomNotifications(roomId: string): void {
  const existing = activeRoomNotifications.get(roomId);
  if (!existing) return;
  activeRoomNotifications.delete(roomId);
  try {
    existing.close();
  } catch {
    // Ignore close errors
  }
}

export function closeAllNotifications(): void {
  for (const notif of activeRoomNotifications.values()) {
    try {
      notif.close();
    } catch {
      // Ignore close errors
    }
  }
  activeRoomNotifications.clear();
}
