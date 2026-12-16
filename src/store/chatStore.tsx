import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ChatMessage,
  ChatRoom,
  CryptoDeviceSummary,
  CryptoEngineStatus,
  CustomEmoteItem,
  CustomEmoteUsage,
  DirectoryUser,
  KeyBackupInfo,
  LightboxItem,
  MatrixEncryptedFile,
  MatrixMediaInfo,
  MatrixMessageContent,
  MatrixSession,
  MatrixSyncResponse,
  MessageMentions,
  PendingAttachment,
  RoomEncryptionState,
  RoomJoinRule,
  SasVerificationState,
  SyncStatus,
  ToastMessage,
} from '../types';
import {
  MatrixSyncLoop,
  PERSONAL_NOTES_ACCOUNT_DATA_TYPE,
  USER_EMOTES_ACCOUNT_DATA_TYPE,
  applyRelationsAndRedactions,
  buildMediaInfoFromAttachment,
  clearMediaObjectUrlCache,
  createRoom,
  deleteMyDevice,
  discoverHomeserver,
  extractDirectRoomIds,
  extractPersonalNotesRoomId,
  extractTimelineRelations,
  extractUserEmotes,
  fetchJoinedMembers,
  fetchJoinedRoomIds,
  fetchMyDevices,
  fetchRoomHistory,
  fetchUserProfile,
  fetchWhoAmI,
  formatMatrixLocalpart,
  generateUniqueShortcode,
  getUserAccountData,
  injectInlineEmotesIntoHtml,
  inviteUserToRoomApi,
  isExplicitAssistantRoomName,
  isSoloRoom,
  joinRoom,
  kindToMatrixMsgType,
  leaveRoom,
  loginWithPassword,
  logoutSession,
  mergeSyncIntoRooms,
  parseUserEmotesAccountData,
  pickCanonicalPersonalAssistant,
  prepareStickerFile,
  putUserAccountData,
  redactRoomEvent,
  registerUser,
  renameMyDevice,
  resolveAuthenticatedMediaUrl,
  resolveEncryptedMediaUrl,
  sanitizeEmoteShortcode,
  searchUserDirectoryApi,
  sendReadReceipt,
  sendRoomEvent,
  sendRoomMessage,
  serializeUserEmotesAccountData,
  setRoomStateEvent,
  timelineEventToChatMessage,
  updateUserAvatarUrl,
  updateUserDisplayName,
  uploadMediaWithProgress,
} from '../api/matrix';
import type { DecryptedEventLookup, TimelineEditPatch, TimelineReactionPatch } from '../api/matrix';
import type { MatrixCryptoManager } from '../api/matrix/crypto';
import { useTheme } from './themeStore';
import { interpolate, useI18n } from '../i18n';
import { getBrandFaviconPngDataUri } from '../components/common/BrandIcon';
import {
  type NotificationPermissionState,
  closeAllNotifications,
  closeRoomNotifications,
  getNotificationPermission,
  isNotificationSupported,
  readNotificationsEnabled,
  requestBrowserNotificationPermission,
  saveNotificationsEnabled,
  showBrowserNotification,
} from '../utils/notifications';
import { clearRoomCache, readRoomCache, writeRoomCache } from '../utils/roomCache';
import { TabCoordinator } from '../utils/tabCoordinator';
import { optimizeImageForUpload } from '../utils/imageOptimizer';
import { clearAllDrafts } from '../utils/drafts';

const SESSION_STORAGE_KEY = 'continuwuity_session_v1';
const PERSONAL_NOTES_STORAGE_PREFIX = 'continuwuity_personal_notes_v1_';

function readStoredPersonalNotesRoomId(userId: string): string | null {
  try {
    const val = localStorage.getItem(`${PERSONAL_NOTES_STORAGE_PREFIX}${userId}`);
    return val && val.startsWith('!') ? val : null;
  } catch {
    return null;
  }
}

function saveStoredPersonalNotesRoomId(userId: string, roomId: string | null): void {
  try {
    const key = `${PERSONAL_NOTES_STORAGE_PREFIX}${userId}`;
    if (roomId) {
      localStorage.setItem(key, roomId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage failures
  }
}

function readStoredSession(): MatrixSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MatrixSession>;
    if (parsed.homeserverUrl && parsed.userId && parsed.accessToken) {
      return {
        homeserverUrl: parsed.homeserverUrl,
        serverDisplayName: parsed.serverDisplayName || parsed.homeserverUrl,
        userId: parsed.userId,
        accessToken: parsed.accessToken,
        deviceId: parsed.deviceId || 'WEB_CLIENT',
        displayName: parsed.displayName,
        avatarMxcUrl: parsed.avatarMxcUrl,
        supportsAuthenticatedMedia: Boolean(parsed.supportsAuthenticatedMedia),
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function saveSession(session: MatrixSession | null): void {
  try {
    if (session) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

function createTxnId(): string {
  return `cw_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyMentionsToContent(
  content: MatrixMessageContent,
  body: string,
  mentions?: MessageMentions,
  inlineEmotes?: CustomEmoteItem[],
): Record<string, string> | undefined {
  let html = escapeHtml(body);
  let hasFormattedHtml = false;

  if (mentions) {
    const userIds = mentions.userIds?.filter(Boolean) || [];
    const hasRoom = Boolean(mentions.room);
    if (userIds.length > 0 || hasRoom) {
      content['m.mentions'] = {
        ...(userIds.length > 0 ? { user_ids: userIds } : {}),
        ...(hasRoom ? { room: true } : {}),
      };
    }

    const targets = mentions.targets?.filter((item) => item.userId && item.displayName) || [];
    if (targets.length > 0) {
      const sorted = [...targets].sort((a, b) => b.displayName.length - a.displayName.length);
      for (const target of sorted) {
        const escapedToken = escapeHtml(`@${target.displayName}`);
        if (html.includes(escapedToken)) {
          const link = `<a href="https://matrix.to/#/${encodeURIComponent(target.userId)}">${escapedToken}</a>`;
          html = html.split(escapedToken).join(link);
          hasFormattedHtml = true;
        }
      }
    }
  }

  let matchedEmotes: Record<string, string> | undefined;
  if (inlineEmotes && inlineEmotes.length > 0) {
    const injected = injectInlineEmotesIntoHtml(html, inlineEmotes);
    if (Object.keys(injected.matchedEmotes).length > 0) {
      html = injected.html;
      matchedEmotes = injected.matchedEmotes;
      hasFormattedHtml = true;
    }
  }

  if (hasFormattedHtml) {
    content.format = 'org.matrix.custom.html';
    content.formatted_body = html.replace(/\n/g, '<br />');
  }

  return matchedEmotes;
}

interface ChatContextValue {
  session: MatrixSession | null;
  isRestoringSession: boolean;
  rooms: Record<string, ChatRoom>;
  activeRoomId: string | null;
  personalNotesRoomId: string | null;
  isOpeningPersonalNotes: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  cryptoStatus: CryptoEngineStatus;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermissionState;
  notificationSupported: boolean;
  setNotificationsEnabled: (enabled: boolean) => Promise<NotificationPermissionState>;
  sendTestNotification: () => boolean;
  replyToMessage: ChatMessage | null;
  editingMessage: ChatMessage | null;
  sasVerifications: SasVerificationState[];
  lightboxItem: LightboxItem | null;
  toasts: ToastMessage[];
  signInWithPassword: (serverInput: string, username: string, password: string) => Promise<void>;
  signInWithToken: (serverInput: string, accessToken: string) => Promise<void>;
  registerAndSignIn: (
    serverInput: string,
    params: { username: string; password: string; displayName?: string; registrationToken?: string },
  ) => Promise<void>;
  signOut: () => Promise<void>;
  reconnectSync: () => void;
  selectRoom: (roomId: string | null) => void;
  setReplyToMessage: (msg: ChatMessage | null) => void;
  setEditingMessage: (msg: ChatMessage | null) => void;
  openLightbox: (item: LightboxItem) => void;
  closeLightbox: () => void;
  pushToast: (tone: ToastMessage['tone'], message: string) => void;
  dismissToast: (id: string) => void;
  sendText: (
    roomId: string,
    body: string,
    replyToEventId?: string,
    mentions?: MessageMentions,
  ) => Promise<void>;
  editMessage: (roomId: string, targetEventId: string, newBody: string) => Promise<void>;
  redactMessage: (roomId: string, targetEventId: string, reason?: string) => Promise<void>;
  toggleReaction: (roomId: string, targetEventId: string, emoji: string) => Promise<void>;
  sendAttachments: (
    roomId: string,
    attachments: PendingAttachment[],
    caption: string,
    replyToEventId?: string,
    mentions?: MessageMentions,
    options?: { compressImages?: boolean },
  ) => Promise<void>;
  sendSticker: (
    roomId: string,
    sticker: {
      url?: string;
      file?: File;
      body: string;
      info?: MatrixMediaInfo;
      replyToEventId?: string;
    },
  ) => Promise<void>;
  customEmotes: CustomEmoteItem[];
  addCustomEmote: (payload: {
    file?: File;
    mxcUrl?: string;
    shortcode: string;
    body?: string;
    usage: CustomEmoteUsage[];
    info?: MatrixMediaInfo;
  }) => Promise<CustomEmoteItem>;
  updateCustomEmote: (
    oldShortcode: string,
    updates: { shortcode?: string; body?: string; usage?: CustomEmoteUsage[] },
  ) => Promise<void>;
  removeCustomEmote: (shortcode: string) => Promise<void>;
  saveMessageAsSticker: (message: ChatMessage) => Promise<CustomEmoteItem>;
  retryMessage: (roomId: string, messageId: string) => Promise<void>;
  removeFailedMessage: (roomId: string, messageId: string) => void;
  loadEarlierHistory: (roomId: string) => Promise<void>;
  acceptInvite: (roomId: string) => Promise<void>;
  declineInvite: (roomId: string) => Promise<void>;
  joinRoomByIdOrAlias: (address: string) => Promise<string>;
  createNewRoom: (payload: {
    name: string;
    topic?: string;
    isPrivate: boolean;
    enableEncryption?: boolean;
  }) => Promise<string>;
  openPersonalNotes: (labels: { name: string; topic: string }) => Promise<string>;
  enableRoomEncryption: (roomId: string) => Promise<void>;
  leaveActiveRoom: (roomId: string) => Promise<void>;
  updateMyProfile: (payload: {
    displayName?: string;
    avatarFile?: File | null;
    removeAvatar?: boolean;
    onUploadProgress?: (percent: number) => void;
  }) => Promise<void>;
  updateRoomSettings: (
    roomId: string,
    payload: {
      name?: string;
      topic?: string;
      joinRule?: RoomJoinRule;
      avatarFile?: File | null;
      removeAvatar?: boolean;
      onUploadProgress?: (percent: number) => void;
    },
  ) => Promise<void>;
  inviteUserToRoom: (roomId: string, userId: string, reason?: string) => Promise<void>;
  searchDirectoryUsers: (term: string) => Promise<DirectoryUser[]>;
  getKeyBackupStatus: () => Promise<KeyBackupInfo>;
  createServerKeyBackup: () => Promise<{ version: string; recoveryKey: string; backedUpCount: number }>;
  restoreServerKeyBackup: (recoveryKey: string) => Promise<{ importedCount: number; totalCount: number; version: string }>;
  exportLocalRoomKeys: () => Promise<string>;
  importLocalRoomKeys: (jsonText: string) => Promise<{ importedCount: number; totalCount: number }>;
  listMyDevices: () => Promise<CryptoDeviceSummary[]>;
  renameDevice: (deviceId: string, displayName: string) => Promise<void>;
  deleteDevice: (deviceId: string, password?: string) => Promise<{ requiresPassword?: boolean }>;
  setDeviceVerified: (deviceId: string, verified: boolean) => Promise<void>;
  startDeviceVerification: (deviceId: string) => Promise<SasVerificationState>;
  acceptDeviceVerification: (flowId: string) => Promise<void>;
  startSasOnVerification: (flowId: string) => Promise<void>;
  confirmDeviceVerification: (flowId: string) => Promise<void>;
  cancelDeviceVerification: (flowId: string) => Promise<void>;
}

export interface ChatActionsValue {
  selectRoom: (roomId: string | null) => void;
  setReplyToMessage: (msg: ChatMessage | null) => void;
  setEditingMessage: (msg: ChatMessage | null) => void;
  openLightbox: (item: LightboxItem) => void;
  closeLightbox: () => void;
  pushToast: (tone: ToastMessage['tone'], message: string) => void;
  dismissToast: (id: string) => void;
  sendText: (
    roomId: string,
    body: string,
    replyToEventId?: string,
    mentions?: MessageMentions,
  ) => Promise<void>;
  editMessage: (roomId: string, targetEventId: string, newBody: string) => Promise<void>;
  redactMessage: (roomId: string, targetEventId: string, reason?: string) => Promise<void>;
  toggleReaction: (roomId: string, targetEventId: string, emoji: string) => Promise<void>;
  sendAttachments: (
    roomId: string,
    attachments: PendingAttachment[],
    caption: string,
    replyToEventId?: string,
    mentions?: MessageMentions,
    options?: { compressImages?: boolean },
  ) => Promise<void>;
  sendSticker: (
    roomId: string,
    sticker: {
      url?: string;
      file?: File;
      body: string;
      info?: MatrixMediaInfo;
      replyToEventId?: string;
    },
  ) => Promise<void>;
  addCustomEmote: (payload: {
    file?: File;
    mxcUrl?: string;
    shortcode: string;
    body?: string;
    usage: CustomEmoteUsage[];
    info?: MatrixMediaInfo;
  }) => Promise<CustomEmoteItem>;
  updateCustomEmote: (
    oldShortcode: string,
    updates: { shortcode?: string; body?: string; usage?: CustomEmoteUsage[] },
  ) => Promise<void>;
  removeCustomEmote: (shortcode: string) => Promise<void>;
  saveMessageAsSticker: (message: ChatMessage) => Promise<CustomEmoteItem>;
  retryMessage: (roomId: string, messageId: string) => Promise<void>;
  removeFailedMessage: (roomId: string, messageId: string) => void;
  loadEarlierHistory: (roomId: string) => Promise<void>;
}

export interface ComposerStateValue {
  replyToMessage: ChatMessage | null;
  editingMessage: ChatMessage | null;
}

const ChatContext = createContext<ChatContextValue | null>(null);
const SessionContext = createContext<MatrixSession | null>(null);
const OpenLightboxContext = createContext<(item: LightboxItem) => void>(() => {});
const CryptoStatusContext = createContext<CryptoEngineStatus>({ state: 'idle' });
const CustomEmotesContext = createContext<CustomEmoteItem[]>([]);
const ComposerStateContext = createContext<ComposerStateValue>({
  replyToMessage: null,
  editingMessage: null,
});
const ChatActionsContext = createContext<ChatActionsValue | null>(null);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resolvedTheme, accentPalette } = useTheme();
  const { t } = useI18n();

  const [session, setSession] = useState<MatrixSession | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [rooms, setRooms] = useState<Record<string, ChatRoom>>({});
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [personalNotesRoomId, setPersonalNotesRoomId] = useState<string | null>(null);
  const [isOpeningPersonalNotes, setIsOpeningPersonalNotes] = useState<boolean>(false);
  const [customEmotes, setCustomEmotes] = useState<CustomEmoteItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cryptoStatus, setCryptoStatus] = useState<CryptoEngineStatus>({ state: 'idle' });
  const [sasVerifications, setSasVerifications] = useState<SasVerificationState[]>([]);
  const [notificationSupported] = useState<boolean>(() => isNotificationSupported());
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(
    () => getNotificationPermission(),
  );
  const [notificationsEnabled, setNotificationsEnabledState] = useState<boolean>(
    () => readNotificationsEnabled() && getNotificationPermission() === 'granted',
  );
  const [replyToMessage, setReplyToMessage] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const syncLoopRef = useRef<MatrixSyncLoop | null>(null);
  const tabCoordRef = useRef<TabCoordinator | null>(null);
  const latestNextBatchRef = useRef<string | undefined>(undefined);
  const cacheWriteTimerRef = useRef<number | null>(null);
  const cryptoRef = useRef<MatrixCryptoManager | null>(null);
  const cryptoStateRef = useRef<RoomEncryptionState['deviceKeyStatus']>('initializing');
  const roomsRef = useRef<Record<string, ChatRoom>>({});
  const activeRoomIdRef = useRef<string | null>(null);
  const personalNotesRoomIdRef = useRef<string | null>(null);
  const notificationsEnabledRef = useRef<boolean>(notificationsEnabled);
  const notifiedEventIdsRef = useRef<Set<string>>(new Set());
  const themeRef = useRef({ resolvedTheme, accentPalette });
  const tRef = useRef(t);
  const joinedMembersCacheRef = useRef<Map<string, string[]>>(new Map());
  const directRoomIdsRef = useRef<Set<string>>(new Set());
  const lastReadSentRef = useRef<Record<string, string>>({});
  const notifiedRedactionIdsRef = useRef<Set<string>>(new Set());
  const hasCompletedServerSyncRef = useRef<boolean>(false);
  const syncReadyWaitersRef = useRef<Array<() => void>>([]);
  const remotePersonalNotesIdRef = useRef<string | null>(null);
  const openingPersonalNotesPromiseRef = useRef<Promise<string> | null>(null);
  const cleanedDuplicateIdsRef = useRef<Set<string>>(new Set());
  const stampedPersonalNotesIdsRef = useRef<Set<string>>(new Set());
  const customEmotesRef = useRef<CustomEmoteItem[]>([]);

  useEffect(() => {
    customEmotesRef.current = customEmotes;
  }, [customEmotes]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
    if (activeRoomId && document.visibilityState === 'visible') {
      closeRoomNotifications(activeRoomId);
    }
  }, [activeRoomId]);

  useEffect(() => {
    personalNotesRoomIdRef.current = personalNotesRoomId;
  }, [personalNotesRoomId]);

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  useEffect(() => {
    themeRef.current = { resolvedTheme, accentPalette };
  }, [resolvedTheme, accentPalette]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Keep browser notification permission in sync when user changes OS/browser site settings
  useEffect(() => {
    if (!notificationSupported) return;

    const refreshPermission = () => {
      const perm = getNotificationPermission();
      setNotificationPermission(perm);
      if (perm === 'granted') {
        const stored = readNotificationsEnabled();
        setNotificationsEnabledState(stored);
      } else {
        setNotificationsEnabledState(false);
      }
    };

    const handleWindowFocus = () => {
      refreshPermission();
      if (activeRoomIdRef.current) {
        closeRoomNotifications(activeRoomIdRef.current);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleWindowFocus();
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          permStatus = status;
          permStatus.onchange = refreshPermission;
        })
        .catch(() => {
          // Safari and some browsers do not support permissions.query('notifications')
        });
    }

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, [notificationSupported]);

  const setNotificationsEnabled = useCallback(
    async (enabled: boolean): Promise<NotificationPermissionState> => {
      if (!enabled) {
        saveNotificationsEnabled(false);
        setNotificationsEnabledState(false);
        closeAllNotifications();
        return getNotificationPermission();
      }

      if (!isNotificationSupported()) {
        setNotificationPermission('unsupported');
        setNotificationsEnabledState(false);
        return 'unsupported';
      }

      const perm = await requestBrowserNotificationPermission();
      setNotificationPermission(perm);

      if (perm === 'granted') {
        saveNotificationsEnabled(true);
        setNotificationsEnabledState(true);
      } else {
        saveNotificationsEnabled(false);
        setNotificationsEnabledState(false);
      }

      return perm;
    },
    [],
  );

  const sendTestNotification = useCallback((): boolean => {
    if (getNotificationPermission() !== 'granted') return false;
    const { resolvedTheme: curTheme, accentPalette: curPalette } = themeRef.current;
    const curT = tRef.current;
    const icon = getBrandFaviconPngDataUri(curTheme, curPalette, 128);
    const created = showBrowserNotification({
      title: curT.notifications.testTitle,
      body: curT.notifications.testBody,
      icon,
      tag: `mote-test-${Date.now()}`,
    });
    return Boolean(created);
  }, []);

  const pushToast = useCallback((tone: ToastMessage['tone'], message: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Restore saved session + hydrate IndexedDB room cache immediately for instant reload
  useEffect(() => {
    let cancelled = false;
    const saved = readStoredSession();
    if (!saved) {
      setIsRestoringSession(false);
      return;
    }

    (async () => {
      // Hydrate local IndexedDB room cache immediately before network completes
      const cached = await readRoomCache(saved);
      if (!cancelled && cached) {
        latestNextBatchRef.current = cached.nextBatch;
        if (cached.personalNotesRoomId) {
          setPersonalNotesRoomId(cached.personalNotesRoomId);
        }
        if (Object.keys(cached.rooms).length > 0) {
          const sanitizedRooms: Record<string, ChatRoom> = {};
          for (const [rid, room] of Object.entries(cached.rooms)) {
            const hasRedacted = room.messages.some((m) => m.type === 'redacted');
            sanitizedRooms[rid] = hasRedacted
              ? { ...room, messages: room.messages.filter((m) => m.type !== 'redacted') }
              : room;
          }
          setRooms(sanitizedRooms);
        }
        // Immediately render cached workspace while verifying token in background
        setSession(saved);
        setIsRestoringSession(false);
      }

      try {
        const who = await fetchWhoAmI(saved.homeserverUrl, saved.accessToken);
        if (cancelled) return;
        let displayName = saved.displayName;
        let avatarMxcUrl = saved.avatarMxcUrl;
        try {
          const profile = await fetchUserProfile(saved, who.user_id);
          displayName = profile.displayname || displayName;
          avatarMxcUrl = profile.avatar_url || avatarMxcUrl;
        } catch {
          // Profile lookup is optional
        }
        const verified: MatrixSession = {
          ...saved,
          userId: who.user_id,
          deviceId: who.device_id || saved.deviceId,
          displayName,
          avatarMxcUrl,
        };
        saveSession(verified);
        setSession((prev) => {
          if (
            prev &&
            prev.homeserverUrl === verified.homeserverUrl &&
            prev.userId === verified.userId &&
            prev.accessToken === verified.accessToken &&
            prev.deviceId === verified.deviceId &&
            prev.displayName === verified.displayName &&
            prev.avatarMxcUrl === verified.avatarMxcUrl
          ) {
            return prev;
          }
          return verified;
        });
      } catch (err) {
        if (!cancelled) {
          // If offline, keep cached session so user can browse cached rooms
          const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
          const isAuthFailure =
            typeof err === 'object' &&
            err !== null &&
            'status' in err &&
            ((err as { status?: number }).status === 401 || (err as { status?: number }).status === 403);
          if (isAuthFailure || (!isOffline && !cached)) {
            saveSession(null);
            void clearRoomCache(saved);
            setSession(null);
            setRooms({});
          } else if (!cached) {
            setSession(saved);
          }
        }
      } finally {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist rooms + nextBatch to IndexedDB with 1.2s debounce for instant zero-blank reloads
  useEffect(() => {
    if (!session || Object.keys(rooms).length === 0) return;
    if (cacheWriteTimerRef.current !== null) {
      window.clearTimeout(cacheWriteTimerRef.current);
    }
    cacheWriteTimerRef.current = window.setTimeout(() => {
      cacheWriteTimerRef.current = null;
      void writeRoomCache(session, {
        nextBatch: latestNextBatchRef.current,
        personalNotesRoomId: personalNotesRoomIdRef.current,
        rooms: roomsRef.current,
      });
    }, 1200);
    return () => {
      if (cacheWriteTimerRef.current !== null) {
        window.clearTimeout(cacheWriteTimerRef.current);
        cacheWriteTimerRef.current = null;
      }
    };
  }, [session, rooms, personalNotesRoomId]);

  const waitForServerSync = useCallback((timeoutMs = 15000): Promise<boolean> => {
    if (hasCompletedServerSyncRef.current) {
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        syncReadyWaitersRef.current = syncReadyWaitersRef.current.filter((fn) => fn !== onReady);
        resolve(ok);
      };
      const onReady = () => done(true);
      const timer = window.setTimeout(() => done(false), timeoutMs);
      syncReadyWaitersRef.current.push(onReady);
    });
  }, []);

  const reconcilePersonalAssistantRooms = useCallback(
    (
      currentSession: MatrixSession,
      roomMap: Record<string, ChatRoom>,
      preferredId?: string | null,
    ) => {
      const effectivePreferred =
        preferredId || remotePersonalNotesIdRef.current || personalNotesRoomIdRef.current;
      const { canonical, duplicates } = pickCanonicalPersonalAssistant(
        roomMap,
        currentSession.userId,
        effectivePreferred,
      );
      if (!canonical) return;

      // If user was viewing an empty duplicate while initial sync finished, switch them to the real canonical room
      const activeId = activeRoomIdRef.current;
      if (activeId && activeId !== canonical.roomId) {
        const activeDup = duplicates.find((d) => d.roomId === activeId);
        if (activeDup && activeDup.messages.length === 0 && canonical.messages.length > 0) {
          activeRoomIdRef.current = canonical.roomId;
          setActiveRoomId(canonical.roomId);
        }
      }

      if (personalNotesRoomIdRef.current !== canonical.roomId) {
        personalNotesRoomIdRef.current = canonical.roomId;
        saveStoredPersonalNotesRoomId(currentSession.userId, canonical.roomId);
        setPersonalNotesRoomId(canonical.roomId);
      }

      if (remotePersonalNotesIdRef.current !== canonical.roomId) {
        remotePersonalNotesIdRef.current = canonical.roomId;
        void putUserAccountData(currentSession, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
          room_id: canonical.roomId,
        }).catch(() => {
          // Best effort convergence across devices
        });
      }

      if (!canonical.isPersonalNotes && !stampedPersonalNotesIdsRef.current.has(canonical.roomId)) {
        stampedPersonalNotesIdsRef.current.add(canonical.roomId);
        void setRoomStateEvent(currentSession, canonical.roomId, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
          enabled: true,
        }).catch(() => {
          // Best effort room state marker
        });
      }

      // Safely clean up ONLY verifiably empty duplicate solo Personal Assistant rooms (never touch rooms with messages)
      for (const dup of duplicates) {
        if (cleanedDuplicateIdsRef.current.has(dup.roomId)) continue;
        if (dup.roomId === activeRoomIdRef.current) continue;
        if (dup.messages.length > 0) continue;
        if (!isSoloRoom(dup, currentSession.userId)) continue;
        if (!dup.isPersonalNotes && !isExplicitAssistantRoomName(dup.name)) continue;

        cleanedDuplicateIdsRef.current.add(dup.roomId);
        void (async () => {
          try {
            let confirmedEmpty = dup.isTimelineComplete === true && dup.messages.length === 0;
            if (!confirmedEmpty && dup.prevBatch) {
              const hist = await fetchRoomHistory(currentSession, dup.roomId, dup.prevBatch, 20);
              const hasAnyMessage = hist.chunk.some(
                (ev) =>
                  !ev.unsigned?.redacted_because &&
                  (ev.type === 'm.room.message' || ev.type === 'm.room.encrypted'),
              );
              if (!hasAnyMessage && (!hist.end || hist.chunk.length < 20)) {
                confirmedEmpty = true;
              }
            }
            if (!confirmedEmpty) return;

            const latestDup = roomsRef.current[dup.roomId];
            if (!latestDup || latestDup.messages.length > 0 || activeRoomIdRef.current === dup.roomId) {
              return;
            }
            await leaveRoom(currentSession, dup.roomId);
            setRooms((prev) => {
              if (!(dup.roomId in prev)) return prev;
              const next = { ...prev };
              delete next[dup.roomId];
              return next;
            });
          } catch {
            // Never fail sync or delete data on cleanup error
          }
        })();
      }
    },
    [],
  );

  // Manage Matrix Rust Crypto WASM engine & /sync long-polling loop whenever session changes
  useEffect(() => {
    if (!session) {
      syncLoopRef.current?.stop();
      syncLoopRef.current = null;
      cryptoRef.current?.close();
      cryptoRef.current = null;
      cryptoStateRef.current = 'initializing';
      joinedMembersCacheRef.current.clear();
      hasCompletedServerSyncRef.current = false;
      remotePersonalNotesIdRef.current = null;
      openingPersonalNotesPromiseRef.current = null;
      cleanedDuplicateIdsRef.current.clear();
      stampedPersonalNotesIdsRef.current.clear();
      setCryptoStatus({ state: 'idle' });
      setSyncStatus('idle');
      setSyncError(null);
      setPersonalNotesRoomId(null);
      setCustomEmotes([]);
      return;
    }

    let cancelled = false;
    joinedMembersCacheRef.current.clear();
    hasCompletedServerSyncRef.current = false;
    remotePersonalNotesIdRef.current = null;
    openingPersonalNotesPromiseRef.current = null;
    cleanedDuplicateIdsRef.current.clear();
    stampedPersonalNotesIdsRef.current.clear();

    // Load cached personal notes room ID immediately, then refresh from Matrix account_data
    const cachedNotesId = readStoredPersonalNotesRoomId(session.userId);
    if (cachedNotesId) {
      personalNotesRoomIdRef.current = cachedNotesId;
      setPersonalNotesRoomId(cachedNotesId);
    }

    void getUserAccountData<{ room_id?: string }>(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE)
      .then((data) => {
        if (cancelled) return;
        const remoteId =
          data && typeof data.room_id === 'string' && data.room_id.startsWith('!')
            ? data.room_id
            : null;
        if (remoteId) {
          remotePersonalNotesIdRef.current = remoteId;
          if (hasCompletedServerSyncRef.current) {
            reconcilePersonalAssistantRooms(session, roomsRef.current, remoteId);
          } else {
            saveStoredPersonalNotesRoomId(session.userId, remoteId);
            personalNotesRoomIdRef.current = remoteId;
            setPersonalNotesRoomId(remoteId);
          }
        }
      })
      .catch(() => {
        // Non-fatal: falls back to /sync account_data or local cache
      });

    void getUserAccountData<Record<string, unknown>>(session, USER_EMOTES_ACCOUNT_DATA_TYPE)
      .then((data) => {
        if (cancelled || !data) return;
        const parsed = parseUserEmotesAccountData(data);
        customEmotesRef.current = parsed;
        setCustomEmotes(parsed);
      })
      .catch(() => {
        // Non-fatal: falls back to /sync account_data
      });

    const retryUndecryptedRooms = async (targetRoomIds: string[]) => {
      const crypto = cryptoRef.current;
      if (!crypto || crypto.isClosed() || cancelled) return;

      const currentRooms = roomsRef.current;
      const updates = new Map<string, Map<string, ChatMessage>>();

      for (const roomId of targetRoomIds) {
        const room = currentRooms[roomId];
        if (!room) continue;
        const pending = room.messages.filter(
          (m) => m.type === 'encrypted' && Boolean(m.rawEncryptedEvent),
        );
        if (pending.length === 0) continue;

        const decryptedByEventId = new Map<string, ChatMessage>();
        for (const msg of pending) {
          if (!msg.rawEncryptedEvent || crypto.isClosed() || cancelled) break;
          const result = await crypto.decryptRoomEvent(roomId, msg.rawEncryptedEvent);
          if (result.ok) {
            const lookup: DecryptedEventLookup = new Map([[msg.rawEncryptedEvent.event_id, result]]);
            const converted = timelineEventToChatMessage(roomId, msg.rawEncryptedEvent, lookup);
            if (converted) {
              decryptedByEventId.set(msg.id, converted);
            }
          }
        }

        if (decryptedByEventId.size > 0) {
          updates.set(roomId, decryptedByEventId);
        }
      }

      if (updates.size === 0 || cancelled) return;

      setRooms((prev) => {
        let changed = false;
        const next: Record<string, ChatRoom> = { ...prev };
        for (const [roomId, replacements] of updates.entries()) {
          const room = prev[roomId];
          if (!room) continue;
          changed = true;
          next[roomId] = {
            ...room,
            messages: room.messages.map((m) => replacements.get(m.id) || m),
          };
        }
        return changed ? next : prev;
      });
    };

    const refreshSasVerifications = () => {
      const crypto = cryptoRef.current;
      if (!crypto || crypto.isClosed() || cancelled) return;
      setSasVerifications(crypto.getActiveSasVerifications());
    };

    const processSyncResponse = async (
      res: MatrixSyncResponse,
      isInitialSync: boolean,
      fromLeaderBroadcast: boolean,
    ) => {
      if (cancelled) return;
      latestNextBatchRef.current = res.next_batch;

      const updatedDirects = extractDirectRoomIds(res);
      if (updatedDirects) {
        directRoomIdsRef.current = updatedDirects;
      }
      const syncedNotesId = extractPersonalNotesRoomId(res);
      if (syncedNotesId) {
        remotePersonalNotesIdRef.current = syncedNotesId;
        if (!hasCompletedServerSyncRef.current) {
          saveStoredPersonalNotesRoomId(session.userId, syncedNotesId);
          personalNotesRoomIdRef.current = syncedNotesId;
          setPersonalNotesRoomId(syncedNotesId);
        }
      }
      const syncedEmotes = extractUserEmotes(res);
      if (syncedEmotes) {
        customEmotesRef.current = syncedEmotes;
        setCustomEmotes(syncedEmotes);
      }

      const crypto = cryptoRef.current;
      const decryptedLookup: DecryptedEventLookup = new Map();

      // Only the leader feeds to_device/device_lists directly into the shared IndexedDB crypto store
      if (!fromLeaderBroadcast && crypto && !crypto.isClosed()) {
        try {
          await crypto.receiveSyncChanges(res);
          refreshSasVerifications();
        } catch {
          // Keep sync moving even if a transient crypto request fails
        }
      }

      if (cancelled) return;

      // Track members of encrypted rooms & decrypt m.room.encrypted timeline events
      if (res.rooms?.join) {
        const usersToTrack = new Set<string>();
        for (const [roomId, joined] of Object.entries(res.rooms.join)) {
          const hasMemberDelta =
            (joined.state?.events || []).some((e) => e.type === 'm.room.member') ||
            (joined.timeline?.events || []).some((e) => e.type === 'm.room.member');
          if (hasMemberDelta) {
            joinedMembersCacheRef.current.delete(roomId);
          }

          const existingEncrypted = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);
          const stateEncrypted =
            (joined.state?.events || []).some((e) => e.type === 'm.room.encryption') ||
            (joined.timeline?.events || []).some((e) => e.type === 'm.room.encryption');
          const isEncryptedRoom = existingEncrypted || stateEncrypted;

          if (isEncryptedRoom && !fromLeaderBroadcast) {
            for (const ev of joined.state?.events || []) {
              if (ev.type === 'm.room.member' && ev.state_key) {
                usersToTrack.add(ev.state_key);
              }
            }
            for (const ev of joined.timeline?.events || []) {
              if (ev.type === 'm.room.member' && ev.state_key) {
                usersToTrack.add(ev.state_key);
              }
            }
          }

          if (crypto && !crypto.isClosed()) {
            for (const ev of joined.timeline?.events || []) {
              if (ev.type === 'm.room.encrypted') {
                const dec = await crypto.decryptRoomEvent(roomId, ev);
                decryptedLookup.set(ev.event_id, dec);
              }
            }
          }
        }

        if (!fromLeaderBroadcast && crypto && !crypto.isClosed() && usersToTrack.size > 0) {
          void crypto.updateTrackedUsers(Array.from(usersToTrack)).catch(() => {
            // Non-fatal
          });
        }
      }

      if (cancelled) return;

      const prevSnapshot = roomsRef.current;
      const mergeOptions = {
        isInitialSync,
        activeRoomId: activeRoomIdRef.current,
        isWindowVisible: document.visibilityState !== 'hidden',
      };

      const mergedRooms = mergeSyncIntoRooms(
        prevSnapshot,
        res,
        session.userId,
        directRoomIdsRef.current,
        decryptedLookup,
        cryptoStateRef.current,
        mergeOptions,
      );
      roomsRef.current = mergedRooms;

      setRooms((prev) =>
        mergeSyncIntoRooms(
          prev,
          res,
          session.userId,
          directRoomIdsRef.current,
          decryptedLookup,
          cryptoStateRef.current,
          mergeOptions,
        ),
      );

      reconcilePersonalAssistantRooms(session, mergedRooms, syncedNotesId);

      if (!hasCompletedServerSyncRef.current) {
        hasCompletedServerSyncRef.current = true;
        const waiters = syncReadyWaitersRef.current.splice(0);
        for (const wake of waiters) {
          wake();
        }
      }

      // Show a brief transient notice when another user withdraws a live message before destroying it
      if (!isInitialSync && res.rooms?.join) {
        if (notifiedRedactionIdsRef.current.size > 400) {
          notifiedRedactionIdsRef.current.clear();
        }
        const curT = tRef.current;
        for (const [roomId, joined] of Object.entries(res.rooms.join)) {
          const prevRoom = prevSnapshot[roomId];
          if (!prevRoom) continue;

          for (const ev of joined.timeline?.events || []) {
            if (ev.type !== 'm.room.redaction') continue;
            const targetId =
              (ev as unknown as { redacts?: string }).redacts ||
              (typeof ev.content?.redacts === 'string' ? ev.content.redacts : undefined);
            if (!targetId || notifiedRedactionIdsRef.current.has(targetId)) continue;

            // Only treat as a message withdrawal if targetId matched an existing message (not an emoji reaction)
            const targetMsg = prevRoom.messages.find(
              (m) => m.id === targetId && m.type !== 'redacted',
            );
            if (!targetMsg) continue;

            notifiedRedactionIdsRef.current.add(targetId);

            setReplyToMessage((cur) => (cur?.id === targetId ? null : cur));
            setEditingMessage((cur) => (cur?.id === targetId ? null : cur));

            if (ev.sender !== session.userId) {
              const senderName =
                prevRoom.members[ev.sender]?.displayName || formatMatrixLocalpart(ev.sender);
              const isActive = activeRoomIdRef.current === roomId;
              const isPairRoom = Boolean(prevRoom.isDirect) || prevRoom.memberCount <= 2;

              if (isActive) {
                pushToast(
                  'info',
                  isPairRoom
                    ? curT.chat.redactedByOtherToast
                    : interpolate(curT.chat.redactedByMemberToast, { name: senderName }),
                );
              } else {
                const roomName =
                  prevRoom.name || prevRoom.canonicalAlias || curT.common.unnamedRoom;
                pushToast(
                  'info',
                  isPairRoom
                    ? interpolate(curT.chat.redactedInRoomOtherToast, { room: roomName })
                    : interpolate(curT.chat.redactedInRoomMemberToast, {
                        room: roomName,
                        name: senderName,
                      }),
                );
              }
            }
          }
        }
      }

      // Fire cross-platform desktop notifications only from leader tab to prevent duplicate popups
      if (
        !fromLeaderBroadcast &&
        !isInitialSync &&
        notificationsEnabledRef.current &&
        getNotificationPermission() === 'granted'
      ) {
        const curT = tRef.current;
        const isWindowInactive =
          document.visibilityState === 'hidden' ||
          (typeof document.hasFocus === 'function' && !document.hasFocus());
        const icon = getBrandFaviconPngDataUri(
          themeRef.current.resolvedTheme,
          themeRef.current.accentPalette,
          128,
        );

        if (notifiedEventIdsRef.current.size > 400) {
          notifiedEventIdsRef.current.clear();
        }

        if (res.rooms?.join) {
          for (const [roomId, joined] of Object.entries(res.rooms.join)) {
            if (roomId === personalNotesRoomIdRef.current) continue;
            if (!isWindowInactive && activeRoomIdRef.current === roomId) continue;

            const incoming = (joined.timeline?.events || [])
              .map((ev) => timelineEventToChatMessage(roomId, ev, decryptedLookup))
              .filter(
                (msg): msg is ChatMessage =>
                  msg !== null &&
                  msg.senderId !== session.userId &&
                  msg.type !== 'redacted' &&
                  !notifiedEventIdsRef.current.has(msg.id),
              );

            if (incoming.length === 0) continue;
            for (const m of incoming) {
              notifiedEventIdsRef.current.add(m.id);
            }

            const latest = incoming[incoming.length - 1];
            const room = prevSnapshot[roomId];
            const senderName =
              room?.members[latest.senderId]?.displayName ||
              formatMatrixLocalpart(latest.senderId);
            const roomName =
              room?.name || room?.canonicalAlias || curT.common.unnamedRoom;

            let preview = '';
            if (latest.type === 'encrypted') {
              preview = curT.notifications.encryptedBody;
            } else if (latest.msgtype === 'm.image') {
              preview = `${curT.sidebar.mediaImagePreview} ${latest.body || ''}`.trim();
            } else if (latest.msgtype === 'm.sticker') {
              preview = `${curT.sidebar.mediaStickerPreview} ${latest.body || ''}`.trim();
            } else if (latest.msgtype === 'm.video') {
              preview = `${curT.sidebar.mediaVideoPreview} ${latest.body || ''}`.trim();
            } else if (latest.msgtype === 'm.audio') {
              preview = `${curT.sidebar.mediaAudioPreview} ${latest.filename || latest.body || ''}`.trim();
            } else if (latest.msgtype === 'm.file') {
              preview = `${curT.sidebar.mediaFilePreview} ${latest.filename || latest.body || ''}`.trim();
            } else {
              preview = latest.body;
            }
            if (preview.length > 140) {
              preview = `${preview.slice(0, 140)}…`;
            }

            const isDmStyle =
              Boolean(room?.isDirect) ||
              roomName.trim().toLowerCase() === senderName.trim().toLowerCase();
            const title = isDmStyle ? senderName : roomName;
            const body = isDmStyle ? preview : `${senderName}: ${preview}`;

            showBrowserNotification({
              title,
              body,
              icon,
              roomId,
              tag: `mote-msg-${latest.id}`,
              onClick: () => {
                setActiveRoomId(roomId);
                setReplyToMessage(null);
                setEditingMessage(null);
              },
            });
          }
        }

        if (res.rooms?.invite) {
          for (const [roomId, invitedPayload] of Object.entries(res.rooms.invite)) {
            if (prevSnapshot[roomId]?.membership === 'invite') continue;
            const inviteKey = `invite:${roomId}`;
            if (notifiedEventIdsRef.current.has(inviteKey)) continue;
            notifiedEventIdsRef.current.add(inviteKey);

            const inviteEvents = invitedPayload.invite_state?.events || [];
            const nameEv = inviteEvents.find((ev) => ev.type === 'm.room.name');
            const aliasEv = inviteEvents.find((ev) => ev.type === 'm.room.canonical_alias');
            const selfInviteEv = inviteEvents.find(
              (ev) => ev.type === 'm.room.member' && ev.state_key === session.userId,
            );
            const inviterId = selfInviteEv?.sender;
            const inviterMemberEv = inviterId
              ? inviteEvents.find(
                  (ev) => ev.type === 'm.room.member' && ev.state_key === inviterId,
                )
              : undefined;

            const inviterDisplayName =
              typeof inviterMemberEv?.content?.displayname === 'string' &&
              inviterMemberEv.content.displayname.trim()
                ? inviterMemberEv.content.displayname.trim()
                : inviterId
                  ? formatMatrixLocalpart(inviterId)
                  : curT.common.unknownUser;
            const roomLabel =
              (typeof nameEv?.content?.name === 'string' && nameEv.content.name.trim()) ||
              (typeof aliasEv?.content?.alias === 'string' && aliasEv.content.alias.trim()) ||
              curT.common.unnamedRoom;

            showBrowserNotification({
              title: curT.notifications.inviteTitle,
              body: interpolate(curT.notifications.inviteBody, {
                sender: inviterDisplayName,
                room: roomLabel,
              }),
              icon,
              roomId,
              tag: `mote-invite-${roomId}`,
            });
          }
        }
      }
    };

    const startSyncLoop = () => {
      if (cancelled || syncLoopRef.current) return;
      const loop = new MatrixSyncLoop(
        session,
        {
          onStatusChange: (status, errMsg) => {
            setSyncStatus(status);
            setSyncError(errMsg || null);
            if (status !== 'idle') {
              tabCoordRef.current?.broadcast({
                type: 'SYNC_STATUS',
                status,
                error: errMsg || null,
              });
            }
          },
          onSyncData: async (res, isInitialSync) => {
            await processSyncResponse(res, isInitialSync, false);
            tabCoordRef.current?.broadcast({
              type: 'SYNC_RESPONSE',
              sync: res,
            });
          },
          onAuthExpired: () => {
            closeAllNotifications();
            cryptoRef.current?.close();
            cryptoRef.current = null;
            cryptoStateRef.current = 'initializing';
            setCryptoStatus({ state: 'idle' });
            setSasVerifications([]);
            saveSession(null);
            void clearRoomCache(session);
            clearMediaObjectUrlCache();
            setSession(null);
            setRooms({});
            setActiveRoomId(null);
            setPersonalNotesRoomId(null);
          },
        },
        latestNextBatchRef.current,
      );

      syncLoopRef.current = loop;
      loop.start();
    };

    cryptoStateRef.current = 'initializing';
    setCryptoStatus({ state: 'initializing' });

    void (async () => {
      try {
        const { MatrixCryptoManager } = await import('../api/matrix/crypto');
        const manager = await MatrixCryptoManager.create(
          session,
          (updatedRoomIds) => {
            void retryUndecryptedRooms(updatedRoomIds);
          },
          () => {
            refreshSasVerifications();
          },
        );
        if (cancelled) {
          manager.close();
          return;
        }
        cryptoRef.current = manager;
        cryptoStateRef.current = 'ready';
        setCryptoStatus({
          state: 'ready',
          ed25519Key: manager.ed25519Key,
          curve25519Key: manager.curve25519Key,
        });
        refreshSasVerifications();
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Crypto initialization failed';
        cryptoRef.current = null;
        cryptoStateRef.current = 'error';
        setCryptoStatus({
          state: 'error',
          errorMessage: message,
        });
      }

      if (cancelled) return;

      // Multi-tab coordinator: only one tab runs /sync; followers receive live updates and auto-promote if leader closes
      const coord = new TabCoordinator(`${session.homeserverUrl}::${session.userId}`, {
        onLeaderChange: (isLeader) => {
          if (cancelled) return;
          if (isLeader) {
            startSyncLoop();
          }
        },
        onMessage: (msg) => {
          if (cancelled) return;
          if (msg.type === 'SYNC_RESPONSE') {
            setSyncStatus('connected');
            setSyncError(null);
            void processSyncResponse(msg.sync, false, true);
          } else if (msg.type === 'SYNC_STATUS') {
            setSyncStatus(msg.status);
            setSyncError(msg.error || null);
          } else if (msg.type === 'SIGNED_OUT') {
            closeAllNotifications();
            syncLoopRef.current?.stop();
            syncLoopRef.current = null;
            cryptoRef.current?.close();
            cryptoRef.current = null;
            saveSession(null);
            setSession(null);
            setRooms({});
            setActiveRoomId(null);
          } else if (msg.type === 'CRYPTO_KEYS_IMPORTED') {
            const targetIds = msg.roomIds || Object.keys(roomsRef.current);
            void retryUndecryptedRooms(targetIds);
          }
        },
      });
      tabCoordRef.current = coord;

      if (!coord.isLeader()) {
        // Follower tab: mark connected once cached rooms are ready; if cache is empty, stay connecting until leader syncs
        setSyncStatus(Object.keys(roomsRef.current).length > 0 ? 'connected' : 'connecting');
      }
    })();

    return () => {
      cancelled = true;
      tabCoordRef.current?.close();
      tabCoordRef.current = null;
      syncLoopRef.current?.stop();
      syncLoopRef.current = null;
      cryptoRef.current?.close();
      cryptoRef.current = null;
    };
  }, [session, reconcilePersonalAssistantRooms]);

  const markActiveRoomRead = useCallback(() => {
    if (!session || !activeRoomId) return;
    if (document.visibilityState === 'hidden') return;
    const room = roomsRef.current[activeRoomId];
    if (!room || room.membership !== 'join') return;

    if (room.unreadCount > 0 || room.highlightCount > 0) {
      setRooms((prev) => {
        const cur = prev[activeRoomId];
        if (!cur || (cur.unreadCount === 0 && cur.highlightCount === 0)) return prev;
        return {
          ...prev,
          [activeRoomId]: {
            ...cur,
            unreadCount: 0,
            highlightCount: 0,
          },
        };
      });
    }

    const latestConfirmed = [...room.messages]
      .reverse()
      .find(
        (m) =>
          m.status === 'sent' &&
          !m.id.startsWith('cw_') &&
          m.senderId !== session.userId,
      );
    if (!latestConfirmed) return;
    if (lastReadSentRef.current[activeRoomId] === latestConfirmed.id) return;

    lastReadSentRef.current[activeRoomId] = latestConfirmed.id;
    void sendReadReceipt(session, activeRoomId, latestConfirmed.id).catch(() => {
      // Non-fatal
    });
  }, [session, activeRoomId]);

  const activeRoom = activeRoomId ? rooms[activeRoomId] : undefined;
  const activeLastMsgId = activeRoom?.messages[activeRoom.messages.length - 1]?.id;
  const activeUnreadCount = activeRoom?.unreadCount ?? 0;

  // Send read receipts whenever active room receives a new message or unread marker
  useEffect(() => {
    markActiveRoomRead();
  }, [markActiveRoomRead, activeLastMsgId, activeUnreadCount]);

  // Attach focus/visibility listeners once per active room instead of on every message tick
  useEffect(() => {
    if (!session || !activeRoomId) return;
    window.addEventListener('focus', markActiveRoomRead);
    document.addEventListener('visibilitychange', markActiveRoomRead);
    return () => {
      window.removeEventListener('focus', markActiveRoomRead);
      document.removeEventListener('visibilitychange', markActiveRoomRead);
    };
  }, [session, activeRoomId, markActiveRoomRead]);

  const signInWithPassword = useCallback(
    async (serverInput: string, username: string, password: string) => {
      const discovered = await discoverHomeserver(serverInput);
      const loginRes = await loginWithPassword(discovered.baseUrl, username, password);

      const newSession: MatrixSession = {
        homeserverUrl: discovered.baseUrl,
        serverDisplayName: new URL(discovered.baseUrl).host,
        userId: loginRes.user_id,
        accessToken: loginRes.access_token,
        deviceId: loginRes.device_id || 'WEB_CLIENT',
        supportsAuthenticatedMedia: discovered.supportsAuthenticatedMedia,
      };

      try {
        const profile = await fetchUserProfile(newSession, newSession.userId);
        newSession.displayName = profile.displayname;
        newSession.avatarMxcUrl = profile.avatar_url;
      } catch {
        // Optional profile lookup
      }

      latestNextBatchRef.current = undefined;
      saveSession(newSession);
      setRooms({});
      setActiveRoomId(null);
      setSession(newSession);
    },
    [],
  );

  const registerAndSignIn = useCallback(
    async (
      serverInput: string,
      params: { username: string; password: string; displayName?: string; registrationToken?: string },
    ) => {
      const discovered = await discoverHomeserver(serverInput);
      const regRes = await registerUser(discovered.baseUrl, params);

      const newSession: MatrixSession = {
        homeserverUrl: discovered.baseUrl,
        serverDisplayName: new URL(discovered.baseUrl).host,
        userId: regRes.user_id,
        accessToken: regRes.access_token,
        deviceId: regRes.device_id || 'WEB_CLIENT',
        supportsAuthenticatedMedia: discovered.supportsAuthenticatedMedia,
      };

      const initialDisplayName = params.displayName?.trim();
      if (initialDisplayName) {
        try {
          await updateUserDisplayName(newSession, initialDisplayName);
          newSession.displayName = initialDisplayName;
        } catch {
          // Optional initial display name sync
        }
      }

      if (!newSession.displayName) {
        try {
          const profile = await fetchUserProfile(newSession, newSession.userId);
          newSession.displayName = profile.displayname;
          newSession.avatarMxcUrl = profile.avatar_url;
        } catch {
          // Optional profile lookup
        }
      }

      saveSession(newSession);
      setRooms({});
      setActiveRoomId(null);
      setSession(newSession);
    },
    [],
  );

  const signInWithToken = useCallback(async (serverInput: string, accessToken: string) => {
    const discovered = await discoverHomeserver(serverInput);
    const trimmedToken = accessToken.trim();
    const who = await fetchWhoAmI(discovered.baseUrl, trimmedToken);

    const newSession: MatrixSession = {
      homeserverUrl: discovered.baseUrl,
      serverDisplayName: new URL(discovered.baseUrl).host,
      userId: who.user_id,
      accessToken: trimmedToken,
      deviceId: who.device_id || 'WEB_TOKEN_SESSION',
      supportsAuthenticatedMedia: discovered.supportsAuthenticatedMedia,
    };

    try {
      const profile = await fetchUserProfile(newSession, newSession.userId);
      newSession.displayName = profile.displayname;
      newSession.avatarMxcUrl = profile.avatar_url;
    } catch {
      // Optional
    }

    latestNextBatchRef.current = undefined;
    saveSession(newSession);
    setRooms({});
    setActiveRoomId(null);
    setSession(newSession);
  }, []);

  const signOut = useCallback(async () => {
    closeAllNotifications();
    tabCoordRef.current?.broadcast({ type: 'SIGNED_OUT' });
    tabCoordRef.current?.close();
    tabCoordRef.current = null;
    syncLoopRef.current?.stop();
    cryptoRef.current?.close();
    cryptoRef.current = null;
    cryptoStateRef.current = 'initializing';
    latestNextBatchRef.current = undefined;
    joinedMembersCacheRef.current.clear();
    notifiedEventIdsRef.current.clear();
    if (session) {
      await clearRoomCache(session);
      clearAllDrafts(session.userId);
      await logoutSession(session);
    }
    saveSession(null);
    clearMediaObjectUrlCache();
    directRoomIdsRef.current = new Set();
    lastReadSentRef.current = {};
    setCryptoStatus({ state: 'idle' });
    setSasVerifications([]);
    setSession(null);
    setRooms({});
    setActiveRoomId(null);
    setReplyToMessage(null);
    setEditingMessage(null);
    setLightboxItem(null);
  }, [session]);

  const reconnectSync = useCallback(() => {
    syncLoopRef.current?.reconnectNow();
  }, []);

  const selectRoom = useCallback((roomId: string | null) => {
    if (roomId) {
      closeRoomNotifications(roomId);
      setRooms((prev) => {
        const cur = prev[roomId];
        if (!cur || (cur.unreadCount === 0 && cur.highlightCount === 0)) return prev;
        return {
          ...prev,
          [roomId]: {
            ...cur,
            unreadCount: 0,
            highlightCount: 0,
          },
        };
      });
    }
    setActiveRoomId(roomId);
    setReplyToMessage(null);
    setEditingMessage(null);
  }, []);

  const updateRoomMessage = useCallback(
    (roomId: string, matcher: (m: ChatMessage) => boolean, updater: (m: ChatMessage) => ChatMessage) => {
      setRooms((prev) => {
        const room = prev[roomId];
        if (!room) return prev;
        return {
          ...prev,
          [roomId]: {
            ...room,
            messages: room.messages.map((m) => (matcher(m) ? updater(m) : m)),
          },
        };
      });
    },
    [],
  );

  const insertOptimisticMessage = useCallback((roomId: string, msg: ChatMessage) => {
    setRooms((prev) => {
      const room = prev[roomId];
      if (!room) return prev;
      return {
        ...prev,
        [roomId]: {
          ...room,
          messages: [...room.messages, msg],
          lastActivityTs: Math.max(room.lastActivityTs, msg.timestamp),
        },
      };
    });
  }, []);

  const getEncryptedRoomRecipients = useCallback(
    async (roomId: string): Promise<string[]> => {
      if (!session) return [];
      const cached = joinedMembersCacheRef.current.get(roomId);
      const room = roomsRef.current[roomId];
      const localMemberIds = room
        ? Object.values(room.members)
            .filter((m) => m.membership === 'join' || m.membership === 'invite')
            .map((m) => m.userId)
        : [];

      if (cached && cached.length > 0) {
        return Array.from(new Set([session.userId, ...cached, ...localMemberIds]));
      }

      try {
        const joinedMap = await fetchJoinedMembers(session, roomId);
        const joinedIds = Object.keys(joinedMap);
        if (joinedIds.length > 0) {
          joinedMembersCacheRef.current.set(roomId, joinedIds);
        }
        return Array.from(new Set([session.userId, ...joinedIds, ...localMemberIds]));
      } catch {
        return Array.from(new Set([session.userId, ...localMemberIds]));
      }
    },
    [session],
  );

  const dispatchTextPayload = useCallback(
    async (
      roomId: string,
      txnId: string,
      body: string,
      replyToEventId?: string,
      mentions?: MessageMentions,
    ) => {
      if (!session) return;
      const content: MatrixMessageContent = {
        msgtype: 'm.text',
        body,
      };
      if (replyToEventId) {
        content['m.relates_to'] = {
          'm.in_reply_to': { event_id: replyToEventId },
        };
      }
      applyMentionsToContent(content, body, mentions, customEmotesRef.current);

      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);

      try {
        let res: { event_id: string };
        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }
          const recipients = await getEncryptedRoomRecipients(roomId);
          const encryptedContent = await crypto.encryptRoomMessage(roomId, recipients, content);
          res = await sendRoomEvent(session, roomId, 'm.room.encrypted', txnId, encryptedContent);
        } else {
          res = await sendRoomMessage(session, roomId, txnId, content);
        }

        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            id: res.event_id,
            isEncryptedOrigin: isEncryptedRoom || m.isEncryptedOrigin,
            status: 'sent',
            errorMessage: undefined,
            retryPayload: undefined,
          }),
        );
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Send failed';
        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            status: 'failed',
            errorMessage: errMsg,
          }),
        );
      }
    },
    [session, getEncryptedRoomRecipients, updateRoomMessage],
  );

  const sendText = useCallback(
    async (
      roomId: string,
      body: string,
      replyToEventId?: string,
      mentions?: MessageMentions,
    ) => {
      if (!session) return;
      const trimmed = body.trim();
      if (!trimmed) return;
      const txnId = createTxnId();
      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);
      const previewProbe: MatrixMessageContent = { msgtype: 'm.text', body: trimmed };
      const matchedCustomEmotes = applyMentionsToContent(
        previewProbe,
        trimmed,
        mentions,
        customEmotesRef.current,
      );

      const optimistic: ChatMessage = {
        id: txnId,
        txnId,
        roomId,
        senderId: session.userId,
        timestamp: Date.now(),
        type: 'message',
        msgtype: 'm.text',
        body: trimmed,
        customEmotes: matchedCustomEmotes,
        isEncryptedOrigin: isEncryptedRoom,
        replyToEventId,
        mentions,
        status: 'sending',
        retryPayload: {
          body: trimmed,
          replyToEventId,
          mentions,
        },
      };

      insertOptimisticMessage(roomId, optimistic);
      setReplyToMessage(null);
      await dispatchTextPayload(roomId, txnId, trimmed, replyToEventId, mentions);
    },
    [session, insertOptimisticMessage, dispatchTextPayload],
  );

  const persistUserEmotes = useCallback(
    async (nextItems: CustomEmoteItem[]) => {
      if (!session) throw new Error('Not signed in');
      const payload = serializeUserEmotesAccountData(nextItems);
      await putUserAccountData(session, USER_EMOTES_ACCOUNT_DATA_TYPE, payload);
      customEmotesRef.current = nextItems;
      setCustomEmotes(nextItems);
    },
    [session],
  );

  const addCustomEmote = useCallback(
    async (payload: {
      file?: File;
      mxcUrl?: string;
      shortcode: string;
      body?: string;
      usage: CustomEmoteUsage[];
      info?: MatrixMediaInfo;
    }): Promise<CustomEmoteItem> => {
      if (!session) throw new Error('Not signed in');

      let finalMxcUrl = payload.mxcUrl?.trim() || '';
      let finalInfo: MatrixMediaInfo | undefined = payload.info;

      if (payload.file) {
        const prepared = await prepareStickerFile(payload.file);
        const uploaded = await uploadMediaWithProgress(session, prepared.file);
        finalMxcUrl = uploaded.content_uri;
        finalInfo = {
          mimetype: prepared.file.type || 'image/png',
          size: prepared.file.size,
          w: prepared.width,
          h: prepared.height,
        };
      }

      if (!finalMxcUrl.startsWith('mxc://')) {
        throw new Error('无效的 Matrix 媒体地址');
      }

      const existing = customEmotesRef.current;
      const cleanCode = generateUniqueShortcode(payload.shortcode || payload.body || 'sticker', existing);
      const usage: CustomEmoteUsage[] =
        payload.usage.length > 0 ? payload.usage : ['sticker', 'emoticon'];

      const item: CustomEmoteItem = {
        shortcode: cleanCode,
        url: finalMxcUrl,
        body: payload.body?.trim() || cleanCode,
        usage,
        info: finalInfo,
        addedAt: Date.now(),
      };

      const next = [item, ...existing];
      await persistUserEmotes(next);
      return item;
    },
    [session, persistUserEmotes],
  );

  const updateCustomEmote = useCallback(
    async (
      oldShortcode: string,
      updates: { shortcode?: string; body?: string; usage?: CustomEmoteUsage[] },
    ): Promise<void> => {
      if (!session) throw new Error('Not signed in');
      const existing = customEmotesRef.current;
      const idx = existing.findIndex((e) => e.shortcode === oldShortcode);
      if (idx === -1) return;

      const current = existing[idx];
      let nextShortcode = current.shortcode;
      if (typeof updates.shortcode === 'string' && updates.shortcode.trim()) {
        const cleaned = sanitizeEmoteShortcode(updates.shortcode);
        if (!cleaned) {
          throw new Error('短码不能为空且仅支持字母、数字、中文、下划线或短横线');
        }
        const others = existing.filter((e) => e.shortcode !== oldShortcode);
        if (others.some((e) => e.shortcode.toLowerCase() === cleaned.toLowerCase())) {
          throw new Error('该短码已存在，请换一个名称');
        }
        nextShortcode = cleaned;
      }

      const nextItem: CustomEmoteItem = {
        ...current,
        shortcode: nextShortcode,
        body: typeof updates.body === 'string' ? updates.body.trim() || nextShortcode : current.body,
        usage:
          updates.usage && updates.usage.length > 0 ? updates.usage : current.usage,
      };

      const next = [...existing];
      next[idx] = nextItem;
      await persistUserEmotes(next);
    },
    [session, persistUserEmotes],
  );

  const removeCustomEmote = useCallback(
    async (shortcode: string): Promise<void> => {
      if (!session) throw new Error('Not signed in');
      const next = customEmotesRef.current.filter((e) => e.shortcode !== shortcode);
      await persistUserEmotes(next);
    },
    [session, persistUserEmotes],
  );

  const sendSticker = useCallback(
    async (
      roomId: string,
      sticker: {
        url?: string;
        file?: File;
        body: string;
        info?: MatrixMediaInfo;
        replyToEventId?: string;
      },
    ): Promise<void> => {
      if (!session) return;
      const txnId = createTxnId();
      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);
      const localPreviewUrl = sticker.file ? URL.createObjectURL(sticker.file) : undefined;
      const label = sticker.body?.trim() || 'Sticker';

      const optimistic: ChatMessage = {
        id: txnId,
        txnId,
        roomId,
        senderId: session.userId,
        timestamp: Date.now(),
        type: 'message',
        msgtype: 'm.sticker',
        body: label,
        mxcUrl: sticker.url,
        localPreviewUrl,
        mediaInfo: sticker.info,
        isEncryptedOrigin: isEncryptedRoom,
        replyToEventId: sticker.replyToEventId,
        status: sticker.file ? 'uploading' : 'sending',
        uploadProgress: sticker.file ? 10 : undefined,
      };

      insertOptimisticMessage(roomId, optimistic);
      setReplyToMessage(null);

      try {
        let preparedFile: File | undefined;
        let resolvedInfo: MatrixMediaInfo = { ...(sticker.info || {}) };

        if (sticker.file) {
          const prep = await prepareStickerFile(sticker.file);
          preparedFile = prep.file;
          resolvedInfo = {
            mimetype: prep.file.type || 'image/png',
            size: prep.file.size,
            w: prep.width || resolvedInfo.w,
            h: prep.height || resolvedInfo.h,
          };
        }

        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }

          if (!preparedFile && sticker.url?.startsWith('mxc://')) {
            const objUrl = await resolveAuthenticatedMediaUrl(session, sticker.url);
            const blob = await fetch(objUrl).then((r) => r.blob());
            const mime = blob.type || resolvedInfo.mimetype || 'image/png';
            const ext = mime.includes('gif')
              ? 'gif'
              : mime.includes('webp')
                ? 'webp'
                : mime.includes('jpeg')
                  ? 'jpg'
                  : 'png';
            preparedFile = new File([blob], `${sanitizeEmoteShortcode(label) || 'sticker'}.${ext}`, {
              type: mime,
            });
            resolvedInfo = {
              ...resolvedInfo,
              mimetype: mime,
              size: preparedFile.size,
            };
          }

          if (!preparedFile) {
            throw new Error('缺少贴纸图片资源');
          }

          const { encryptMediaAttachment } = await import('../api/matrix/crypto');
          const { encryptedFile, encryptionInfo } = await encryptMediaAttachment(preparedFile);
          const uploadRes = await uploadMediaWithProgress(session, encryptedFile, (pct) => {
            updateRoomMessage(
              roomId,
              (m) => m.txnId === txnId || m.id === txnId,
              (m) => ({ ...m, status: 'uploading', uploadProgress: pct }),
            );
          });

          const encryptedMeta: MatrixEncryptedFile = {
            ...encryptionInfo,
            url: uploadRes.content_uri,
          };

          const stickerContent: Record<string, unknown> = {
            body: label,
            file: encryptedMeta,
            info: resolvedInfo,
          };
          if (sticker.replyToEventId) {
            stickerContent['m.relates_to'] = {
              'm.in_reply_to': { event_id: sticker.replyToEventId },
            };
          }

          const recipients = await getEncryptedRoomRecipients(roomId);
          const encryptedEvent = await crypto.encryptRoomEvent(
            roomId,
            recipients,
            'm.sticker',
            stickerContent,
          );
          const sendRes = await sendRoomEvent(
            session,
            roomId,
            'm.room.encrypted',
            txnId,
            encryptedEvent,
          );

          updateRoomMessage(
            roomId,
            (m) => m.txnId === txnId || m.id === txnId,
            (m) => ({
              ...m,
              id: sendRes.event_id,
              mxcUrl: uploadRes.content_uri,
              encryptedFile: encryptedMeta,
              mediaInfo: resolvedInfo,
              isEncryptedOrigin: true,
              status: 'sent',
              uploadProgress: undefined,
            }),
          );
        } else {
          let finalMxc = sticker.url || '';
          if (preparedFile) {
            const uploadRes = await uploadMediaWithProgress(session, preparedFile, (pct) => {
              updateRoomMessage(
                roomId,
                (m) => m.txnId === txnId || m.id === txnId,
                (m) => ({ ...m, status: 'uploading', uploadProgress: pct }),
              );
            });
            finalMxc = uploadRes.content_uri;
          }

          if (!finalMxc.startsWith('mxc://')) {
            throw new Error('无效的贴纸地址');
          }

          const stickerContent: Record<string, unknown> = {
            body: label,
            url: finalMxc,
            info: resolvedInfo,
          };
          if (sticker.replyToEventId) {
            stickerContent['m.relates_to'] = {
              'm.in_reply_to': { event_id: sticker.replyToEventId },
            };
          }

          const sendRes = await sendRoomEvent(session, roomId, 'm.sticker', txnId, stickerContent);
          updateRoomMessage(
            roomId,
            (m) => m.txnId === txnId || m.id === txnId,
            (m) => ({
              ...m,
              id: sendRes.event_id,
              mxcUrl: finalMxc,
              mediaInfo: resolvedInfo,
              status: 'sent',
              uploadProgress: undefined,
            }),
          );
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Sticker send failed';
        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            status: 'failed',
            uploadProgress: undefined,
            errorMessage: errMsg,
          }),
        );
      }
    },
    [session, insertOptimisticMessage, getEncryptedRoomRecipients, updateRoomMessage],
  );

  const saveMessageAsSticker = useCallback(
    async (message: ChatMessage): Promise<CustomEmoteItem> => {
      if (!session) throw new Error('Not signed in');
      if (message.msgtype !== 'm.image' && message.msgtype !== 'm.sticker') {
        throw new Error('仅支持收藏图片或贴纸消息');
      }

      const rawLabel = (message.body || message.filename || 'sticker')
        .replace(/\.[^.]+$/, '')
        .trim();

      // If it is already an unencrypted mxc:// media asset, reuse it directly without re-uploading
      if (message.mxcUrl?.startsWith('mxc://') && !message.encryptedFile) {
        const alreadySaved = customEmotesRef.current.find((e) => e.url === message.mxcUrl);
        if (alreadySaved) {
          return alreadySaved;
        }
        return addCustomEmote({
          mxcUrl: message.mxcUrl,
          shortcode: rawLabel || 'sticker',
          body: rawLabel || 'Sticker',
          usage: ['sticker', 'emoticon'],
          info: message.mediaInfo,
        });
      }

      // For E2EE room attachments, decrypt locally and upload as a clean personal mxc:// asset
      if (message.encryptedFile) {
        const objUrl = await resolveEncryptedMediaUrl(
          session,
          message.encryptedFile,
          message.mediaInfo?.mimetype,
        );
        const blob = await fetch(objUrl).then((r) => r.blob());
        const mime = blob.type || message.mediaInfo?.mimetype || 'image/png';
        const ext = mime.includes('gif')
          ? 'gif'
          : mime.includes('webp')
            ? 'webp'
            : mime.includes('jpeg')
              ? 'jpg'
              : 'png';
        const file = new File([blob], `${sanitizeEmoteShortcode(rawLabel) || 'sticker'}.${ext}`, {
          type: mime,
        });
        return addCustomEmote({
          file,
          shortcode: rawLabel || 'sticker',
          body: rawLabel || 'Sticker',
          usage: ['sticker', 'emoticon'],
        });
      }

      throw new Error('无法读取该图片资源');
    },
    [session, addCustomEmote],
  );

  const editMessage = useCallback(
    async (roomId: string, targetEventId: string, newBody: string) => {
      if (!session) return;
      const trimmed = newBody.trim();
      if (!trimmed) return;
      const txnId = createTxnId();
      const now = Date.now();
      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);

      // Optimistic local update
      updateRoomMessage(
        roomId,
        (m) => m.id === targetEventId,
        (m) => ({
          ...m,
          body: trimmed,
          isEdited: true,
          editedAt: now,
        }),
      );
      setEditingMessage(null);

      const content: MatrixMessageContent = {
        msgtype: 'm.text',
        body: `* ${trimmed}`,
        'm.new_content': {
          msgtype: 'm.text',
          body: trimmed,
        },
        'm.relates_to': {
          rel_type: 'm.replace',
          event_id: targetEventId,
        },
      };

      try {
        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }
          const recipients = await getEncryptedRoomRecipients(roomId);
          const encryptedContent = await crypto.encryptRoomMessage(roomId, recipients, content);
          await sendRoomEvent(session, roomId, 'm.room.encrypted', txnId, encryptedContent);
        } else {
          await sendRoomMessage(session, roomId, txnId, content);
        }
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to edit message');
      }
    },
    [session, getEncryptedRoomRecipients, updateRoomMessage, pushToast],
  );

  const redactMessage = useCallback(
    async (roomId: string, targetEventId: string, reason?: string) => {
      if (!session) return;
      const txnId = createTxnId();
      const removedMsg = roomsRef.current[roomId]?.messages.find((m) => m.id === targetEventId);

      notifiedRedactionIdsRef.current.add(targetEventId);
      setReplyToMessage((cur) => (cur?.id === targetEventId ? null : cur));
      setEditingMessage((cur) => (cur?.id === targetEventId ? null : cur));

      // Optimistically destroy message immediately without keeping a permanent tombstone
      setRooms((prev) => {
        const room = prev[roomId];
        if (!room) return prev;
        const nextMessages = room.messages.filter((m) => m.id !== targetEventId);
        if (nextMessages.length === room.messages.length) return prev;
        if (removedMsg?.localPreviewUrl) {
          URL.revokeObjectURL(removedMsg.localPreviewUrl);
        }
        return {
          ...prev,
          [roomId]: {
            ...room,
            messages: nextMessages,
          },
        };
      });

      try {
        await redactRoomEvent(session, roomId, targetEventId, txnId, reason);
        pushToast('info', tRef.current.chat.redactedBySelfToast);
      } catch (err) {
        notifiedRedactionIdsRef.current.delete(targetEventId);
        if (removedMsg) {
          setRooms((prev) => {
            const room = prev[roomId];
            if (!room || room.messages.some((m) => m.id === removedMsg.id)) return prev;
            const restored = [...room.messages, removedMsg].sort(
              (a, b) => a.timestamp - b.timestamp,
            );
            return {
              ...prev,
              [roomId]: {
                ...room,
                messages: restored,
              },
            };
          });
        }
        pushToast('error', err instanceof Error ? err.message : 'Failed to redact message');
      }
    },
    [session, pushToast],
  );

  const toggleReaction = useCallback(
    async (roomId: string, targetEventId: string, emoji: string) => {
      if (!session || !emoji) return;
      const room = roomsRef.current[roomId];
      const target = room?.messages.find((m) => m.id === targetEventId);
      if (!target || target.type === 'redacted' || target.status !== 'sent') return;

      const existingGroup = target.reactions?.[emoji];
      const existingEventId = existingGroup?.eventIds?.[session.userId];
      const txnId = createTxnId();

      if (existingEventId) {
        // Optimistically remove own reaction
        updateRoomMessage(
          roomId,
          (m) => m.id === targetEventId,
          (m) => {
            const cur = { ...(m.reactions || {}) };
            const group = cur[emoji];
            if (!group) return m;
            const nextUsers = group.users.filter((u) => u !== session.userId);
            const nextEventIds = { ...group.eventIds };
            delete nextEventIds[session.userId];
            if (nextUsers.length === 0) {
              delete cur[emoji];
            } else {
              cur[emoji] = { key: emoji, users: nextUsers, eventIds: nextEventIds };
            }
            return {
              ...m,
              reactions: Object.keys(cur).length > 0 ? cur : undefined,
            };
          },
        );
        try {
          if (!existingEventId.startsWith('cw_')) {
            await redactRoomEvent(session, roomId, existingEventId, txnId);
          }
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Failed to remove reaction');
        }
        return;
      }

      // Optimistically add own reaction
      updateRoomMessage(
        roomId,
        (m) => m.id === targetEventId,
        (m) => {
          const cur = { ...(m.reactions || {}) };
          const group = cur[emoji];
          const nextUsers = group?.users.includes(session.userId)
            ? group.users
            : [...(group?.users || []), session.userId];
          cur[emoji] = {
            key: emoji,
            users: nextUsers,
            eventIds: { ...(group?.eventIds || {}), [session.userId]: txnId },
          };
          return { ...m, reactions: cur };
        },
      );

      const reactionContent = {
        'm.relates_to': {
          rel_type: 'm.annotation',
          event_id: targetEventId,
          key: emoji,
        },
      };

      const isEncryptedRoom = Boolean(room?.encryption.isEncrypted);
      try {
        let res: { event_id: string };
        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }
          const recipients = await getEncryptedRoomRecipients(roomId);
          const encryptedContent = await crypto.encryptRoomEvent(
            roomId,
            recipients,
            'm.reaction',
            reactionContent,
          );
          res = await sendRoomEvent(session, roomId, 'm.room.encrypted', txnId, encryptedContent);
        } else {
          res = await sendRoomEvent(session, roomId, 'm.reaction', txnId, reactionContent);
        }

        // Update local optimistic reaction txnId with real event_id so toggling off works immediately
        updateRoomMessage(
          roomId,
          (m) => m.id === targetEventId,
          (m) => {
            const group = m.reactions?.[emoji];
            if (!group) return m;
            return {
              ...m,
              reactions: {
                ...m.reactions,
                [emoji]: {
                  ...group,
                  eventIds: { ...group.eventIds, [session.userId]: res.event_id },
                },
              },
            };
          },
        );
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to send reaction');
      }
    },
    [session, getEncryptedRoomRecipients, updateRoomMessage, pushToast],
  );

  const dispatchMediaPayload = useCallback(
    async (
      roomId: string,
      txnId: string,
      file: File,
      msgtype: string,
      mediaInfo: ChatMessage['mediaInfo'],
      caption: string,
      replyToEventId?: string,
      mentions?: MessageMentions,
      thumbnailFile?: File,
      thumbnailMeta?: { width: number; height: number; mimetype: string; size: number },
    ) => {
      if (!session) return;
      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);

      try {
        let fileToUpload = file;
        let encryptedFileMeta: MatrixEncryptedFile | undefined;
        let enrichedInfo: ChatMessage['mediaInfo'] = mediaInfo ? { ...mediaInfo } : undefined;

        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }
          const { encryptMediaAttachment } = await import('../api/matrix/crypto');

          // Encrypt and upload lightweight thumbnail first when available
          if (thumbnailFile && thumbnailMeta) {
            try {
              const encThumb = await encryptMediaAttachment(thumbnailFile);
              const thumbUpload = await uploadMediaWithProgress(session, encThumb.encryptedFile);
              enrichedInfo = {
                ...(enrichedInfo || {}),
                thumbnail_file: {
                  ...encThumb.encryptionInfo,
                  url: thumbUpload.content_uri,
                },
                thumbnail_info: {
                  mimetype: thumbnailMeta.mimetype,
                  size: thumbnailMeta.size,
                  w: thumbnailMeta.width,
                  h: thumbnailMeta.height,
                },
              };
            } catch {
              // Non-fatal thumbnail upload error
            }
          }

          const { encryptedFile, encryptionInfo } = await encryptMediaAttachment(file);
          fileToUpload = encryptedFile;

          const uploadRes = await uploadMediaWithProgress(session, fileToUpload, (progress) => {
            updateRoomMessage(
              roomId,
              (m) => m.txnId === txnId || m.id === txnId,
              (m) => ({ ...m, status: 'uploading', uploadProgress: progress }),
            );
          });

          encryptedFileMeta = {
            ...encryptionInfo,
            url: uploadRes.content_uri,
          };

          updateRoomMessage(
            roomId,
            (m) => m.txnId === txnId || m.id === txnId,
            (m) => ({
              ...m,
              status: 'sending',
              uploadProgress: 100,
              mxcUrl: uploadRes.content_uri,
              encryptedFile: encryptedFileMeta,
              mediaInfo: enrichedInfo,
            }),
          );

          const bodyText = caption.trim() || file.name;
          const content: MatrixMessageContent = {
            msgtype,
            body: bodyText,
            filename: file.name,
            file: encryptedFileMeta,
            info: enrichedInfo,
          };
          if (replyToEventId) {
            content['m.relates_to'] = {
              'm.in_reply_to': { event_id: replyToEventId },
            };
          }
          if (caption.trim()) {
            applyMentionsToContent(content, bodyText, mentions);
          }

          const recipients = await getEncryptedRoomRecipients(roomId);
          const encryptedContent = await crypto.encryptRoomMessage(roomId, recipients, content);
          const sendRes = await sendRoomEvent(
            session,
            roomId,
            'm.room.encrypted',
            txnId,
            encryptedContent,
          );

          updateRoomMessage(
            roomId,
            (m) => m.txnId === txnId || m.id === txnId,
            (m) => ({
              ...m,
              id: sendRes.event_id,
              mxcUrl: uploadRes.content_uri,
              encryptedFile: encryptedFileMeta,
              mediaInfo: enrichedInfo,
              isEncryptedOrigin: true,
              status: 'sent',
              uploadProgress: undefined,
              errorMessage: undefined,
              retryPayload: undefined,
            }),
          );
          return;
        }

        // Plaintext room: upload optional thumbnail first
        if (thumbnailFile && thumbnailMeta) {
          try {
            const thumbUpload = await uploadMediaWithProgress(session, thumbnailFile);
            enrichedInfo = {
              ...(enrichedInfo || {}),
              thumbnail_url: thumbUpload.content_uri,
              thumbnail_info: {
                mimetype: thumbnailMeta.mimetype,
                size: thumbnailMeta.size,
                w: thumbnailMeta.width,
                h: thumbnailMeta.height,
              },
            };
          } catch {
            // Non-fatal thumbnail upload error
          }
        }

        const uploadRes = await uploadMediaWithProgress(session, fileToUpload, (progress) => {
          updateRoomMessage(
            roomId,
            (m) => m.txnId === txnId || m.id === txnId,
            (m) => ({ ...m, status: 'uploading', uploadProgress: progress }),
          );
        });

        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            status: 'sending',
            uploadProgress: 100,
            mxcUrl: uploadRes.content_uri,
            mediaInfo: enrichedInfo,
          }),
        );

        const bodyText = caption.trim() || file.name;
        const content: MatrixMessageContent = {
          msgtype,
          body: bodyText,
          filename: file.name,
          url: uploadRes.content_uri,
          info: enrichedInfo,
        };
        if (replyToEventId) {
          content['m.relates_to'] = {
            'm.in_reply_to': { event_id: replyToEventId },
          };
        }
        if (caption.trim()) {
          applyMentionsToContent(content, bodyText, mentions);
        }

        const sendRes = await sendRoomMessage(session, roomId, txnId, content);
        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            id: sendRes.event_id,
            mxcUrl: uploadRes.content_uri,
            mediaInfo: enrichedInfo,
            status: 'sent',
            uploadProgress: undefined,
            errorMessage: undefined,
            retryPayload: undefined,
          }),
        );
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Upload failed';
        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            status: 'failed',
            errorMessage: errMsg,
          }),
        );
      }
    },
    [session, getEncryptedRoomRecipients, updateRoomMessage],
  );

  const sendAttachments = useCallback(
    async (
      roomId: string,
      attachments: PendingAttachment[],
      caption: string,
      replyToEventId?: string,
      mentions?: MessageMentions,
      options?: { compressImages?: boolean },
    ) => {
      if (!session || attachments.length === 0) return;
      setReplyToMessage(null);
      const shouldCompress = options?.compressImages !== false;

      // Optimize images (compress oversized rasters + generate lightweight thumbnails)
      const prepared = await Promise.all(
        attachments.map(async (att) => {
          if (att.kind === 'image') {
            const opt = await optimizeImageForUpload(att.file, { compress: shouldCompress });
            return {
              att: {
                ...att,
                file: opt.file,
                width: opt.width ?? att.width,
                height: opt.height ?? att.height,
              },
              thumbnail: opt.thumbnail,
            };
          }
          return { att, thumbnail: undefined };
        }),
      );

      // Insert optimistic cards immediately for all selected attachments
      const jobs = prepared.map(({ att, thumbnail }, index) => {
        const txnId = createTxnId();
        const msgtype = kindToMatrixMsgType(att.kind);
        const mediaInfo = buildMediaInfoFromAttachment(att);
        const itemCaption = index === 0 ? caption.trim() : '';
        const itemMentions = index === 0 && itemCaption ? mentions : undefined;
        const localPreviewUrl =
          att.kind === 'image' || att.kind === 'video'
            ? URL.createObjectURL(att.file)
            : undefined;

        const optimistic: ChatMessage = {
          id: txnId,
          txnId,
          roomId,
          senderId: session.userId,
          timestamp: Date.now() + index,
          type: 'message',
          msgtype,
          body: itemCaption || att.file.name,
          filename: att.file.name,
          localPreviewUrl,
          mediaInfo,
          replyToEventId: index === 0 ? replyToEventId : undefined,
          mentions: itemMentions,
          status: 'uploading',
          uploadProgress: 1,
          retryPayload: {
            body: itemCaption,
            file: att.file,
            replyToEventId: index === 0 ? replyToEventId : undefined,
            mentions: itemMentions,
          },
        };

        insertOptimisticMessage(roomId, optimistic);
        return {
          txnId,
          file: att.file,
          msgtype,
          mediaInfo,
          caption: itemCaption,
          replyToEventId: index === 0 ? replyToEventId : undefined,
          mentions: itemMentions,
          thumbnail,
        };
      });

      // Upload and send sequentially to preserve message ordering cleanly
      for (const job of jobs) {
        await dispatchMediaPayload(
          roomId,
          job.txnId,
          job.file,
          job.msgtype,
          job.mediaInfo,
          job.caption,
          job.replyToEventId,
          job.mentions,
          job.thumbnail?.file,
          job.thumbnail
            ? {
                width: job.thumbnail.width,
                height: job.thumbnail.height,
                mimetype: job.thumbnail.mimetype,
                size: job.thumbnail.size,
              }
            : undefined,
        );
      }
    },
    [session, insertOptimisticMessage, dispatchMediaPayload],
  );

  const retryMessage = useCallback(
    async (roomId: string, messageId: string) => {
      const room = roomsRef.current[roomId];
      const msg = room?.messages.find((m) => m.id === messageId);
      if (!msg || !msg.retryPayload) return;

      const txnId = msg.txnId || msg.id;
      if (msg.retryPayload.file) {
        updateRoomMessage(
          roomId,
          (m) => m.id === messageId,
          (m) => ({
            ...m,
            status: 'uploading',
            uploadProgress: 1,
            errorMessage: undefined,
          }),
        );
        await dispatchMediaPayload(
          roomId,
          txnId,
          msg.retryPayload.file,
          msg.msgtype,
          msg.mediaInfo,
          msg.retryPayload.body,
          msg.retryPayload.replyToEventId,
          msg.retryPayload.mentions,
        );
      } else {
        updateRoomMessage(
          roomId,
          (m) => m.id === messageId,
          (m) => ({
            ...m,
            status: 'sending',
            errorMessage: undefined,
          }),
        );
        await dispatchTextPayload(
          roomId,
          txnId,
          msg.retryPayload.body,
          msg.retryPayload.replyToEventId,
          msg.retryPayload.mentions,
        );
      }
    },
    [updateRoomMessage, dispatchMediaPayload, dispatchTextPayload],
  );

  const removeFailedMessage = useCallback((roomId: string, messageId: string) => {
    setRooms((prev) => {
      const room = prev[roomId];
      if (!room) return prev;
      const target = room.messages.find((m) => m.id === messageId);
      if (target?.localPreviewUrl) {
        URL.revokeObjectURL(target.localPreviewUrl);
      }
      return {
        ...prev,
        [roomId]: {
          ...room,
          messages: room.messages.filter((m) => m.id !== messageId),
        },
      };
    });
  }, []);

  const loadEarlierHistory = useCallback(
    async (roomId: string) => {
      if (!session) return;
      const room = roomsRef.current[roomId];
      if (!room || !room.prevBatch || room.isLoadingHistory || !room.hasMoreHistory) return;

      setRooms((prev) => {
        const current = prev[roomId];
        if (!current) return prev;
        return {
          ...prev,
          [roomId]: { ...current, isLoadingHistory: true },
        };
      });

      try {
        const res = await fetchRoomHistory(session, roomId, room.prevBatch, 35);
        const decryptedLookup: DecryptedEventLookup = new Map();
        const crypto = cryptoRef.current;
        if (crypto && !crypto.isClosed()) {
          for (const ev of res.chunk || []) {
            if (ev.type === 'm.room.encrypted') {
              const dec = await crypto.decryptRoomEvent(roomId, ev);
              decryptedLookup.set(ev.event_id, dec);
            }
          }
        }

        const olderMessages: ChatMessage[] = [];
        const olderEdits: TimelineEditPatch[] = [];
        const olderReactions: TimelineReactionPatch[] = [];
        const olderRedactions = new Set<string>();

        for (const ev of res.chunk || []) {
          if (ev.type === 'm.room.redaction') {
            const targetId =
              (ev as unknown as { redacts?: string }).redacts ||
              (typeof ev.content?.redacts === 'string' ? ev.content.redacts : undefined);
            if (targetId) olderRedactions.add(targetId);
          }
          const rels = extractTimelineRelations(ev, decryptedLookup);
          if (rels.edit) olderEdits.push(rels.edit);
          if (rels.reaction) olderReactions.push(rels.reaction);

          const converted = timelineEventToChatMessage(roomId, ev, decryptedLookup);
          if (converted) olderMessages.push(converted);
        }

        setRooms((prev) => {
          const current = prev[roomId];
          if (!current) return prev;
          const existingIds = new Set(current.messages.map((m) => m.id));
          const uniqueOlder = olderMessages.filter((m) => !existingIds.has(m.id));
          const combined = [...uniqueOlder, ...current.messages].sort(
            (a, b) => a.timestamp - b.timestamp,
          );
          const merged = applyRelationsAndRedactions(
            combined,
            olderEdits,
            olderReactions,
            olderRedactions,
          );
          return {
            ...prev,
            [roomId]: {
              ...current,
              messages: merged,
              prevBatch: res.end,
              hasMoreHistory: Boolean(res.end && res.chunk.length > 0),
              isLoadingHistory: false,
            },
          };
        });
      } catch (err) {
        setRooms((prev) => {
          const current = prev[roomId];
          if (!current) return prev;
          return {
            ...prev,
            [roomId]: { ...current, isLoadingHistory: false },
          };
        });
        pushToast('error', err instanceof Error ? err.message : 'Failed to load history');
      }
    },
    [session, pushToast],
  );

  const acceptInvite = useCallback(
    async (roomId: string) => {
      if (!session) return;
      await joinRoom(session, roomId);
      setActiveRoomId(roomId);
    },
    [session],
  );

  const declineInvite = useCallback(
    async (roomId: string) => {
      if (!session) return;
      await leaveRoom(session, roomId);
      setRooms((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
    },
    [session],
  );

  const joinRoomByIdOrAlias = useCallback(
    async (address: string): Promise<string> => {
      if (!session) throw new Error('Not signed in');
      const res = await joinRoom(session, address);
      setActiveRoomId(res.room_id);
      return res.room_id;
    },
    [session],
  );

  const createNewRoom = useCallback(
    async (payload: {
      name: string;
      topic?: string;
      isPrivate: boolean;
      enableEncryption?: boolean;
    }): Promise<string> => {
      if (!session) throw new Error('Not signed in');
      const res = await createRoom(session, payload);
      setActiveRoomId(res.room_id);
      return res.room_id;
    },
    [session],
  );

  const openPersonalNotes = useCallback(
    async (labels: { name: string; topic: string }): Promise<string> => {
      if (!session) throw new Error('Not signed in');

      // 1. Fast path: open existing linked room if already joined locally
      const currentLinkedId = personalNotesRoomIdRef.current;
      if (currentLinkedId && roomsRef.current[currentLinkedId]?.membership === 'join') {
        setActiveRoomId(currentLinkedId);
        setReplyToMessage(null);
        return currentLinkedId;
      }

      // Deduplicate concurrent clicks/calls
      if (openingPersonalNotesPromiseRef.current) {
        return openingPersonalNotesPromiseRef.current;
      }

      const task = (async (): Promise<string> => {
        setIsOpeningPersonalNotes(true);
        try {
          // 2. Always verify with the Matrix homeserver BEFORE ever creating a new room,
          //    preventing duplicate Personal Assistants when signing in on a fresh device.
          const [remoteData, joinedRoomIds] = await Promise.all([
            getUserAccountData<{ room_id?: string }>(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE),
            fetchJoinedRoomIds(session),
          ]);
          const joinedSet = new Set(joinedRoomIds);
          const remoteId =
            remoteData && typeof remoteData.room_id === 'string' && remoteData.room_id.startsWith('!')
              ? remoteData.room_id
              : null;
          if (remoteId) {
            remotePersonalNotesIdRef.current = remoteId;
          }

          const activateExistingRoom = (roomId: string, persistRemote: boolean): string => {
            saveStoredPersonalNotesRoomId(session.userId, roomId);
            personalNotesRoomIdRef.current = roomId;
            setPersonalNotesRoomId(roomId);
            setRooms((prev) => {
              if (prev[roomId]) return prev;
              return {
                ...prev,
                [roomId]: {
                  roomId,
                  name: labels.name,
                  topic: labels.topic,
                  joinRule: 'invite',
                  isDirect: false,
                  isPersonalNotes: true,
                  membership: 'join',
                  memberCount: 1,
                  members: {
                    [session.userId]: {
                      userId: session.userId,
                      displayName: session.displayName || formatMatrixLocalpart(session.userId),
                      avatarMxcUrl: session.avatarMxcUrl,
                      membership: 'join',
                    },
                  },
                  encryption: {
                    isEncrypted: false,
                    deviceKeyStatus: 'not-encrypted',
                  },
                  messages: [],
                  typingUserIds: [],
                  readReceipts: {},
                  unreadCount: 0,
                  highlightCount: 0,
                  hasMoreHistory: true,
                  isLoadingHistory: false,
                  lastActivityTs: 0,
                },
              };
            });
            setActiveRoomId(roomId);
            setReplyToMessage(null);
            if (persistRemote && remotePersonalNotesIdRef.current !== roomId) {
              remotePersonalNotesIdRef.current = roomId;
              void putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
                room_id: roomId,
              }).catch(() => {
                // Best effort
              });
            }
            return roomId;
          };

          // 3. If initial /sync already finished, select the canonical Personal Assistant room
          if (hasCompletedServerSyncRef.current) {
            const { canonical } = pickCanonicalPersonalAssistant(
              roomsRef.current,
              session.userId,
              remoteId || personalNotesRoomIdRef.current,
            );
            if (canonical) {
              return activateExistingRoom(canonical.roomId, true);
            }
          }

          // 4. If server account_data points to a room we are still joined to, open it immediately
          //    even if initial /sync or crypto initialization is still in progress on a new device!
          if (remoteId && joinedSet.has(remoteId)) {
            return activateExistingRoom(remoteId, false);
          }

          // 5. If this account already has joined rooms on the server, wait for initial /sync
          //    to inspect them so we never accidentally create a duplicate Personal Assistant.
          if (joinedRoomIds.length > 0 && !hasCompletedServerSyncRef.current) {
            const synced = await waitForServerSync(15000);
            if (!synced) {
              throw new Error(tRef.current.assistant.openFailed);
            }
          }

          const { canonical } = pickCanonicalPersonalAssistant(
            roomsRef.current,
            session.userId,
            remoteId || personalNotesRoomIdRef.current,
          );
          if (canonical) {
            return activateExistingRoom(canonical.roomId, true);
          }

          // 6. Confirmed no existing Personal Assistant room on the server — create one with state marker
          const res = await createRoom(session, {
            name: labels.name,
            topic: labels.topic,
            isPrivate: true,
            enableEncryption: false,
            isPersonalNotes: true,
          });
          const newRoomId = res.room_id;
          saveStoredPersonalNotesRoomId(session.userId, newRoomId);
          personalNotesRoomIdRef.current = newRoomId;
          remotePersonalNotesIdRef.current = newRoomId;
          setPersonalNotesRoomId(newRoomId);

          // Optimistically seed the room locally so the user can start typing immediately
          setRooms((prev) => {
            if (prev[newRoomId]) return prev;
            return {
              ...prev,
              [newRoomId]: {
                roomId: newRoomId,
                name: labels.name,
                topic: labels.topic,
                joinRule: 'invite',
                isDirect: false,
                isPersonalNotes: true,
                isTimelineComplete: true,
                membership: 'join',
                memberCount: 1,
                members: {
                  [session.userId]: {
                    userId: session.userId,
                    displayName: session.displayName || formatMatrixLocalpart(session.userId),
                    avatarMxcUrl: session.avatarMxcUrl,
                    membership: 'join',
                  },
                },
                encryption: {
                  isEncrypted: false,
                  deviceKeyStatus: 'not-encrypted',
                },
                messages: [],
                typingUserIds: [],
                readReceipts: {},
                unreadCount: 0,
                highlightCount: 0,
                hasMoreHistory: false,
                isLoadingHistory: false,
                lastActivityTs: Date.now(),
              },
            };
          });

          setActiveRoomId(newRoomId);
          setReplyToMessage(null);

          try {
            await putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
              room_id: newRoomId,
            });
          } catch {
            // Retry once in case of transient failure; room state marker also preserves identity
            void putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
              room_id: newRoomId,
            }).catch(() => {});
          }

          return newRoomId;
        } finally {
          openingPersonalNotesPromiseRef.current = null;
          setIsOpeningPersonalNotes(false);
        }
      })();

      openingPersonalNotesPromiseRef.current = task;
      return task;
    },
    [session, waitForServerSync],
  );

  const enableRoomEncryption = useCallback(
    async (roomId: string) => {
      if (!session) throw new Error('Not signed in');
      await setRoomStateEvent(session, roomId, 'm.room.encryption', {
        algorithm: 'm.megolm.v1.aes-sha2',
      });
      joinedMembersCacheRef.current.delete(roomId);
      setRooms((prev) => {
        const room = prev[roomId];
        if (!room) return prev;
        return {
          ...prev,
          [roomId]: {
            ...room,
            encryption: {
              isEncrypted: true,
              algorithm: 'm.megolm.v1.aes-sha2',
              deviceKeyStatus:
                cryptoStateRef.current === 'not-encrypted' ? 'ready' : cryptoStateRef.current,
            },
          },
        };
      });
    },
    [session],
  );

  const leaveActiveRoom = useCallback(
    async (roomId: string) => {
      if (!session) return;
      await leaveRoom(session, roomId);
      if (roomId === personalNotesRoomIdRef.current) {
        saveStoredPersonalNotesRoomId(session.userId, null);
        personalNotesRoomIdRef.current = null;
        remotePersonalNotesIdRef.current = null;
        setPersonalNotesRoomId(null);
        void putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {}).catch(() => {
          // Best effort
        });
      }
      setRooms((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      setActiveRoomId((prev) => (prev === roomId ? null : prev));
    },
    [session],
  );

  const updateMyProfile = useCallback(
    async (payload: {
      displayName?: string;
      avatarFile?: File | null;
      removeAvatar?: boolean;
      onUploadProgress?: (percent: number) => void;
    }) => {
      if (!session) throw new Error('Not signed in');
      let nextAvatarMxc = session.avatarMxcUrl;
      let nextDisplayName = session.displayName;

      if (payload.avatarFile) {
        const uploaded = await uploadMediaWithProgress(
          session,
          payload.avatarFile,
          payload.onUploadProgress,
        );
        await updateUserAvatarUrl(session, uploaded.content_uri);
        nextAvatarMxc = uploaded.content_uri;
      } else if (payload.removeAvatar) {
        await updateUserAvatarUrl(session, null);
        nextAvatarMxc = undefined;
      }

      if (
        payload.displayName !== undefined &&
        payload.displayName.trim() !== (session.displayName || '').trim()
      ) {
        await updateUserDisplayName(session, payload.displayName);
        nextDisplayName = payload.displayName.trim() || undefined;
      }

      const updatedSession: MatrixSession = {
        ...session,
        displayName: nextDisplayName,
        avatarMxcUrl: nextAvatarMxc,
      };
      saveSession(updatedSession);
      setSession(updatedSession);

      // Reflect updated self profile across joined room member maps immediately
      setRooms((prev) => {
        const next: Record<string, ChatRoom> = {};
        for (const [id, room] of Object.entries(prev)) {
          const selfMember = room.members[session.userId];
          if (selfMember) {
            next[id] = {
              ...room,
              members: {
                ...room.members,
                [session.userId]: {
                  ...selfMember,
                  displayName: nextDisplayName || formatMatrixLocalpart(session.userId),
                  avatarMxcUrl: nextAvatarMxc,
                },
              },
            };
          } else {
            next[id] = room;
          }
        }
        return next;
      });
    },
    [session],
  );

  const updateRoomSettings = useCallback(
    async (
      roomId: string,
      payload: {
        name?: string;
        topic?: string;
        joinRule?: RoomJoinRule;
        avatarFile?: File | null;
        removeAvatar?: boolean;
        onUploadProgress?: (percent: number) => void;
      },
    ) => {
      if (!session) throw new Error('Not signed in');
      const currentRoom = rooms[roomId];
      let nextAvatarMxc = currentRoom?.avatarMxcUrl;

      if (payload.avatarFile) {
        const uploaded = await uploadMediaWithProgress(
          session,
          payload.avatarFile,
          payload.onUploadProgress,
        );
        await setRoomStateEvent(session, roomId, 'm.room.avatar', { url: uploaded.content_uri });
        nextAvatarMxc = uploaded.content_uri;
      } else if (payload.removeAvatar) {
        await setRoomStateEvent(session, roomId, 'm.room.avatar', {});
        nextAvatarMxc = undefined;
      }

      if (payload.name !== undefined && payload.name.trim() !== (currentRoom?.name || '').trim()) {
        await setRoomStateEvent(session, roomId, 'm.room.name', { name: payload.name.trim() });
      }

      if (payload.topic !== undefined && payload.topic.trim() !== (currentRoom?.topic || '').trim()) {
        await setRoomStateEvent(session, roomId, 'm.room.topic', { topic: payload.topic.trim() });
      }

      if (payload.joinRule && payload.joinRule !== currentRoom?.joinRule) {
        await setRoomStateEvent(session, roomId, 'm.room.join_rules', {
          join_rule: payload.joinRule,
        });
      }

      setRooms((prev) => {
        const room = prev[roomId];
        if (!room) return prev;
        return {
          ...prev,
          [roomId]: {
            ...room,
            name: payload.name !== undefined ? payload.name.trim() : room.name,
            topic: payload.topic !== undefined ? payload.topic.trim() : room.topic,
            joinRule: payload.joinRule || room.joinRule,
            avatarMxcUrl: nextAvatarMxc,
          },
        };
      });
    },
    [session, rooms],
  );

  const inviteUserToRoom = useCallback(
    async (roomId: string, userId: string, reason?: string) => {
      if (!session) throw new Error('Not signed in');
      await inviteUserToRoomApi(session, roomId, userId, reason);
    },
    [session],
  );

  const searchDirectoryUsers = useCallback(
    async (term: string): Promise<DirectoryUser[]> => {
      if (!session || !term.trim()) return [];
      const res = await searchUserDirectoryApi(session, term, 8);
      return (res.results || []).map((item) => ({
        userId: item.user_id,
        displayName: item.display_name,
        avatarMxcUrl: item.avatar_url,
      }));
    },
    [session],
  );

  const redecryptAllPendingRooms = useCallback(async () => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) return;
    const currentRooms = roomsRef.current;
    const updates = new Map<string, Map<string, ChatMessage>>();

    for (const [roomId, room] of Object.entries(currentRooms)) {
      const pending = room.messages.filter(
        (m) => m.type === 'encrypted' && Boolean(m.rawEncryptedEvent),
      );
      if (pending.length === 0) continue;
      const decryptedByEventId = new Map<string, ChatMessage>();
      for (const msg of pending) {
        if (!msg.rawEncryptedEvent || crypto.isClosed()) break;
        const result = await crypto.decryptRoomEvent(roomId, msg.rawEncryptedEvent);
        if (result.ok) {
          const lookup: DecryptedEventLookup = new Map([[msg.rawEncryptedEvent.event_id, result]]);
          const converted = timelineEventToChatMessage(roomId, msg.rawEncryptedEvent, lookup);
          if (converted) {
            decryptedByEventId.set(msg.id, converted);
          }
        }
      }
      if (decryptedByEventId.size > 0) {
        updates.set(roomId, decryptedByEventId);
      }
    }

    if (updates.size === 0) return;
    setRooms((prev) => {
      let changed = false;
      const next: Record<string, ChatRoom> = { ...prev };
      for (const [roomId, replacements] of updates.entries()) {
        const room = prev[roomId];
        if (!room) continue;
        changed = true;
        next[roomId] = {
          ...room,
          messages: room.messages.map((m) => replacements.get(m.id) || m),
        };
      }
      return changed ? next : prev;
    });
  }, []);

  const getKeyBackupStatus = useCallback(async (): Promise<KeyBackupInfo> => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) {
      return { hasServerBackup: false, localBackupEnabled: false };
    }
    return crypto.getKeyBackupStatus();
  }, []);

  const createServerKeyBackup = useCallback(async () => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) {
      throw new Error('Matrix E2EE engine is not ready');
    }
    return crypto.createServerKeyBackup();
  }, []);

  const restoreServerKeyBackup = useCallback(
    async (recoveryKey: string) => {
      const crypto = cryptoRef.current;
      if (!crypto || crypto.isClosed()) {
        throw new Error('Matrix E2EE engine is not ready');
      }
      const res = await crypto.restoreServerKeyBackup(recoveryKey);
      await redecryptAllPendingRooms();
      tabCoordRef.current?.broadcast({ type: 'CRYPTO_KEYS_IMPORTED' });
      return res;
    },
    [redecryptAllPendingRooms],
  );

  const exportLocalRoomKeys = useCallback(async () => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) {
      throw new Error('Matrix E2EE engine is not ready');
    }
    return crypto.exportLocalRoomKeysJson();
  }, []);

  const importLocalRoomKeys = useCallback(
    async (jsonText: string) => {
      const crypto = cryptoRef.current;
      if (!crypto || crypto.isClosed()) {
        throw new Error('Matrix E2EE engine is not ready');
      }
      const res = await crypto.importLocalRoomKeysJson(jsonText);
      await redecryptAllPendingRooms();
      tabCoordRef.current?.broadcast({ type: 'CRYPTO_KEYS_IMPORTED' });
      return res;
    },
    [redecryptAllPendingRooms],
  );

  const listMyDevices = useCallback(async (): Promise<CryptoDeviceSummary[]> => {
    if (!session) return [];
    const [httpDevices, cryptoDevices] = await Promise.all([
      fetchMyDevices(session),
      cryptoRef.current && !cryptoRef.current.isClosed()
        ? cryptoRef.current.getOwnCryptoDevices().catch(() => [])
        : Promise.resolve([]),
    ]);
    const cryptoMap = new Map(cryptoDevices.map((d) => [d.deviceId, d]));
    return httpDevices
      .map((d) => {
        const c = cryptoMap.get(d.device_id);
        const isCurrent = d.device_id === session.deviceId;
        return {
          deviceId: d.device_id,
          displayName: d.display_name || c?.displayName,
          lastSeenIp: d.last_seen_ip,
          lastSeenTs: d.last_seen_ts,
          ed25519Key: isCurrent ? cryptoRef.current?.ed25519Key || c?.ed25519Key : c?.ed25519Key,
          isCurrent,
          isVerified: isCurrent ? true : Boolean(c?.isVerified),
          isLocallyTrusted: isCurrent ? true : Boolean(c?.isLocallyTrusted),
          isCrossSigningTrusted: Boolean(c?.isCrossSigningTrusted),
          isBlacklisted: Boolean(c?.isBlacklisted),
        };
      })
      .sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        return (b.lastSeenTs || 0) - (a.lastSeenTs || 0);
      });
  }, [session]);

  const renameDevice = useCallback(
    async (deviceId: string, displayName: string) => {
      if (!session) throw new Error('Not signed in');
      await renameMyDevice(session, deviceId, displayName);
    },
    [session],
  );

  const deleteDevice = useCallback(
    async (deviceId: string, password?: string) => {
      if (!session) throw new Error('Not signed in');
      return deleteMyDevice(session, deviceId, password);
    },
    [session],
  );

  const setDeviceVerified = useCallback(async (deviceId: string, verified: boolean) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) {
      throw new Error('Matrix E2EE engine is not ready');
    }
    await crypto.setDeviceLocalTrust(deviceId, verified);
  }, []);

  const startDeviceVerification = useCallback(async (deviceId: string) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) {
      throw new Error('Matrix E2EE engine is not ready');
    }
    const state = await crypto.startDeviceSasVerification(deviceId);
    setSasVerifications(crypto.getActiveSasVerifications());
    return state;
  }, []);

  const acceptDeviceVerification = useCallback(async (flowId: string) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) return;
    await crypto.acceptSasVerification(flowId);
    setSasVerifications(crypto.getActiveSasVerifications());
  }, []);

  const startSasOnVerification = useCallback(async (flowId: string) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) return;
    await crypto.startSasOnReadyRequest(flowId);
    setSasVerifications(crypto.getActiveSasVerifications());
  }, []);

  const confirmDeviceVerification = useCallback(async (flowId: string) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) return;
    await crypto.confirmSasMatch(flowId);
    setSasVerifications(crypto.getActiveSasVerifications());
  }, []);

  const cancelDeviceVerification = useCallback(async (flowId: string) => {
    const crypto = cryptoRef.current;
    if (!crypto || crypto.isClosed()) return;
    await crypto.cancelSasVerification(flowId);
    setSasVerifications(crypto.getActiveSasVerifications());
  }, []);

  const closeLightbox = useCallback(() => setLightboxItem(null), []);

  const composerStateValue = useMemo<ComposerStateValue>(
    () => ({ replyToMessage, editingMessage }),
    [replyToMessage, editingMessage],
  );

  const chatActionsValue = useMemo<ChatActionsValue>(
    () => ({
      selectRoom,
      setReplyToMessage,
      setEditingMessage,
      openLightbox: setLightboxItem,
      closeLightbox,
      pushToast,
      dismissToast,
      sendText,
      editMessage,
      redactMessage,
      toggleReaction,
      sendAttachments,
      sendSticker,
      addCustomEmote,
      updateCustomEmote,
      removeCustomEmote,
      saveMessageAsSticker,
      retryMessage,
      removeFailedMessage,
      loadEarlierHistory,
    }),
    [
      selectRoom,
      closeLightbox,
      pushToast,
      dismissToast,
      sendText,
      editMessage,
      redactMessage,
      toggleReaction,
      sendAttachments,
      sendSticker,
      addCustomEmote,
      updateCustomEmote,
      removeCustomEmote,
      saveMessageAsSticker,
      retryMessage,
      removeFailedMessage,
      loadEarlierHistory,
    ],
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      session,
      isRestoringSession,
      rooms,
      activeRoomId,
      personalNotesRoomId,
      isOpeningPersonalNotes,
      syncStatus,
      syncError,
      cryptoStatus,
      notificationsEnabled,
      notificationPermission,
      notificationSupported,
      setNotificationsEnabled,
      sendTestNotification,
      replyToMessage,
      editingMessage,
      sasVerifications,
      lightboxItem,
      toasts,
      signInWithPassword,
      signInWithToken,
      registerAndSignIn,
      signOut,
      reconnectSync,
      selectRoom,
      setReplyToMessage,
      setEditingMessage,
      openLightbox: setLightboxItem,
      closeLightbox,
      pushToast,
      dismissToast,
      sendText,
      editMessage,
      redactMessage,
      toggleReaction,
      sendAttachments,
      sendSticker,
      customEmotes,
      addCustomEmote,
      updateCustomEmote,
      removeCustomEmote,
      saveMessageAsSticker,
      retryMessage,
      removeFailedMessage,
      loadEarlierHistory,
      acceptInvite,
      declineInvite,
      joinRoomByIdOrAlias,
      createNewRoom,
      openPersonalNotes,
      enableRoomEncryption,
      leaveActiveRoom,
      updateMyProfile,
      updateRoomSettings,
      inviteUserToRoom,
      searchDirectoryUsers,
      getKeyBackupStatus,
      createServerKeyBackup,
      restoreServerKeyBackup,
      exportLocalRoomKeys,
      importLocalRoomKeys,
      listMyDevices,
      renameDevice,
      deleteDevice,
      setDeviceVerified,
      startDeviceVerification,
      acceptDeviceVerification,
      startSasOnVerification,
      confirmDeviceVerification,
      cancelDeviceVerification,
    }),
    [
      session,
      isRestoringSession,
      rooms,
      activeRoomId,
      personalNotesRoomId,
      isOpeningPersonalNotes,
      syncStatus,
      syncError,
      cryptoStatus,
      notificationsEnabled,
      notificationPermission,
      notificationSupported,
      setNotificationsEnabled,
      sendTestNotification,
      replyToMessage,
      editingMessage,
      sasVerifications,
      lightboxItem,
      toasts,
      signInWithPassword,
      signInWithToken,
      registerAndSignIn,
      signOut,
      reconnectSync,
      selectRoom,
      closeLightbox,
      pushToast,
      dismissToast,
      sendText,
      editMessage,
      redactMessage,
      toggleReaction,
      sendAttachments,
      sendSticker,
      customEmotes,
      addCustomEmote,
      updateCustomEmote,
      removeCustomEmote,
      saveMessageAsSticker,
      retryMessage,
      removeFailedMessage,
      loadEarlierHistory,
      acceptInvite,
      declineInvite,
      joinRoomByIdOrAlias,
      createNewRoom,
      openPersonalNotes,
      enableRoomEncryption,
      leaveActiveRoom,
      updateMyProfile,
      updateRoomSettings,
      inviteUserToRoom,
      searchDirectoryUsers,
      getKeyBackupStatus,
      createServerKeyBackup,
      restoreServerKeyBackup,
      exportLocalRoomKeys,
      importLocalRoomKeys,
      listMyDevices,
      renameDevice,
      deleteDevice,
      setDeviceVerified,
      startDeviceVerification,
      acceptDeviceVerification,
      startSasOnVerification,
      confirmDeviceVerification,
      cancelDeviceVerification,
    ],
  );

  return (
    <SessionContext.Provider value={session}>
      <CryptoStatusContext.Provider value={cryptoStatus}>
        <CustomEmotesContext.Provider value={customEmotes}>
          <OpenLightboxContext.Provider value={setLightboxItem}>
            <ComposerStateContext.Provider value={composerStateValue}>
              <ChatActionsContext.Provider value={chatActionsValue}>
                <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
              </ChatActionsContext.Provider>
            </ComposerStateContext.Provider>
          </OpenLightboxContext.Provider>
        </CustomEmotesContext.Provider>
      </CryptoStatusContext.Provider>
    </SessionContext.Provider>
  );
};

export function useSession(): MatrixSession | null {
  return useContext(SessionContext);
}

export function useCryptoStatus(): CryptoEngineStatus {
  return useContext(CryptoStatusContext);
}

export function useCustomEmotes(): CustomEmoteItem[] {
  return useContext(CustomEmotesContext);
}

export function useOpenLightbox(): (item: LightboxItem) => void {
  return useContext(OpenLightboxContext);
}

export function useComposerState(): ComposerStateValue {
  return useContext(ComposerStateContext);
}

export function useChatActions(): ChatActionsValue {
  const ctx = useContext(ChatActionsContext);
  if (!ctx) {
    throw new Error('useChatActions must be used within ChatProvider');
  }
  return ctx;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return ctx;
}
