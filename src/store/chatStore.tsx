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
  CryptoEngineStatus,
  DirectoryUser,
  LightboxItem,
  MatrixEncryptedFile,
  MatrixMessageContent,
  MatrixSession,
  MessageMentions,
  PendingAttachment,
  RoomEncryptionState,
  RoomJoinRule,
  SyncStatus,
  ToastMessage,
} from '../types';
import {
  MatrixSyncLoop,
  PERSONAL_NOTES_ACCOUNT_DATA_TYPE,
  buildMediaInfoFromAttachment,
  clearMediaObjectUrlCache,
  createRoom,
  discoverHomeserver,
  extractDirectRoomIds,
  extractPersonalNotesRoomId,
  fetchJoinedMembers,
  fetchRoomHistory,
  fetchUserProfile,
  fetchWhoAmI,
  formatMatrixLocalpart,
  getUserAccountData,
  inviteUserToRoomApi,
  joinRoom,
  kindToMatrixMsgType,
  leaveRoom,
  loginWithPassword,
  logoutSession,
  mergeSyncIntoRooms,
  putUserAccountData,
  registerUser,
  searchUserDirectoryApi,
  sendReadReceipt,
  sendRoomEvent,
  sendRoomMessage,
  setRoomStateEvent,
  timelineEventToChatMessage,
  updateUserAvatarUrl,
  updateUserDisplayName,
  uploadMediaWithProgress,
} from '../api/matrix';
import type { DecryptedEventLookup } from '../api/matrix';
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
): void {
  if (!mentions) return;
  const userIds = mentions.userIds?.filter(Boolean) || [];
  const hasRoom = Boolean(mentions.room);
  if (userIds.length === 0 && !hasRoom) return;

  content['m.mentions'] = {
    ...(userIds.length > 0 ? { user_ids: userIds } : {}),
    ...(hasRoom ? { room: true } : {}),
  };

  const targets = mentions.targets?.filter((item) => item.userId && item.displayName) || [];
  if (targets.length === 0) return;

  let html = escapeHtml(body);
  let replaced = false;
  const sorted = [...targets].sort((a, b) => b.displayName.length - a.displayName.length);
  for (const target of sorted) {
    const escapedToken = escapeHtml(`@${target.displayName}`);
    if (html.includes(escapedToken)) {
      const link = `<a href="https://matrix.to/#/${encodeURIComponent(target.userId)}">${escapedToken}</a>`;
      html = html.split(escapedToken).join(link);
      replaced = true;
    }
  }
  if (replaced) {
    content.format = 'org.matrix.custom.html';
    content.formatted_body = html.replace(/\n/g, '<br />');
  }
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
  lightboxItem: LightboxItem | null;
  toasts: ToastMessage[];
  signInWithPassword: (serverInput: string, username: string, password: string) => Promise<void>;
  signInWithToken: (serverInput: string, accessToken: string) => Promise<void>;
  registerAndSignIn: (
    serverInput: string,
    params: { username: string; password: string; registrationToken?: string },
  ) => Promise<void>;
  signOut: () => Promise<void>;
  reconnectSync: () => void;
  selectRoom: (roomId: string | null) => void;
  setReplyToMessage: (msg: ChatMessage | null) => void;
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
  sendAttachments: (
    roomId: string,
    attachments: PendingAttachment[],
    caption: string,
    replyToEventId?: string,
    mentions?: MessageMentions,
  ) => Promise<void>;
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
}

const ChatContext = createContext<ChatContextValue | null>(null);
const SessionContext = createContext<MatrixSession | null>(null);
const OpenLightboxContext = createContext<(item: LightboxItem) => void>(() => {});

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resolvedTheme, accentPalette } = useTheme();
  const { t } = useI18n();

  const [session, setSession] = useState<MatrixSession | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [rooms, setRooms] = useState<Record<string, ChatRoom>>({});
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [personalNotesRoomId, setPersonalNotesRoomId] = useState<string | null>(null);
  const [isOpeningPersonalNotes, setIsOpeningPersonalNotes] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cryptoStatus, setCryptoStatus] = useState<CryptoEngineStatus>({ state: 'idle' });
  const [notificationSupported] = useState<boolean>(() => isNotificationSupported());
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(
    () => getNotificationPermission(),
  );
  const [notificationsEnabled, setNotificationsEnabledState] = useState<boolean>(
    () => readNotificationsEnabled() && getNotificationPermission() === 'granted',
  );
  const [replyToMessage, setReplyToMessage] = useState<ChatMessage | null>(null);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const syncLoopRef = useRef<MatrixSyncLoop | null>(null);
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

  // Restore saved session on initial load
  useEffect(() => {
    let cancelled = false;
    const saved = readStoredSession();
    if (!saved) {
      setIsRestoringSession(false);
      return;
    }

    (async () => {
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
        setSession(verified);
      } catch {
        if (!cancelled) {
          saveSession(null);
          setSession(null);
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

  // Manage Matrix Rust Crypto WASM engine & /sync long-polling loop whenever session changes
  useEffect(() => {
    if (!session) {
      syncLoopRef.current?.stop();
      syncLoopRef.current = null;
      cryptoRef.current?.close();
      cryptoRef.current = null;
      cryptoStateRef.current = 'initializing';
      joinedMembersCacheRef.current.clear();
      setCryptoStatus({ state: 'idle' });
      setSyncStatus('idle');
      setSyncError(null);
      setPersonalNotesRoomId(null);
      return;
    }

    let cancelled = false;
    joinedMembersCacheRef.current.clear();

    // Load cached personal notes room ID immediately, then refresh from Matrix account_data
    const cachedNotesId = readStoredPersonalNotesRoomId(session.userId);
    if (cachedNotesId) {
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
          saveStoredPersonalNotesRoomId(session.userId, remoteId);
          setPersonalNotesRoomId(remoteId);
        }
      })
      .catch(() => {
        // Non-fatal: falls back to /sync account_data or local cache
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

    const startSyncLoop = () => {
      if (cancelled) return;
      const loop = new MatrixSyncLoop(session, {
        onStatusChange: (status, errMsg) => {
          setSyncStatus(status);
          setSyncError(errMsg || null);
        },
        onSyncData: async (res, isInitialSync) => {
          if (cancelled) return;

          const updatedDirects = extractDirectRoomIds(res);
          if (updatedDirects) {
            directRoomIdsRef.current = updatedDirects;
          }
          const syncedNotesId = extractPersonalNotesRoomId(res);
          if (syncedNotesId) {
            saveStoredPersonalNotesRoomId(session.userId, syncedNotesId);
            setPersonalNotesRoomId(syncedNotesId);
          }

          const crypto = cryptoRef.current;
          const decryptedLookup: DecryptedEventLookup = new Map();

          // 1. Feed to_device events, device lists, and OTK counts into OlmMachine BEFORE decrypting
          if (crypto && !crypto.isClosed()) {
            try {
              await crypto.receiveSyncChanges(res);
            } catch {
              // Keep sync moving even if a transient crypto request fails
            }
          }

          if (cancelled) return;

          // 2. Track members of encrypted rooms & decrypt m.room.encrypted timeline events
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

              if (isEncryptedRoom) {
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

            if (crypto && !crypto.isClosed() && usersToTrack.size > 0) {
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

          // 3. Fire cross-platform desktop notifications for new incremental messages & invites
          if (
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

            // Prevent unbounded growth of deduplication set
            if (notifiedEventIdsRef.current.size > 400) {
              notifiedEventIdsRef.current.clear();
            }

            // New messages in joined rooms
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
                  },
                });
              }
            }

            // Newly arrived room invites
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
        },
        onAuthExpired: () => {
          closeAllNotifications();
          cryptoRef.current?.close();
          cryptoRef.current = null;
          cryptoStateRef.current = 'initializing';
          setCryptoStatus({ state: 'idle' });
          saveSession(null);
          clearMediaObjectUrlCache();
          setSession(null);
          setRooms({});
          setActiveRoomId(null);
          setPersonalNotesRoomId(null);
        },
      });

      syncLoopRef.current = loop;
      loop.start();
    };

    cryptoStateRef.current = 'initializing';
    setCryptoStatus({ state: 'initializing' });

    void (async () => {
      try {
        const { MatrixCryptoManager } = await import('../api/matrix/crypto');
        const manager = await MatrixCryptoManager.create(session, (updatedRoomIds) => {
          void retryUndecryptedRooms(updatedRoomIds);
        });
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

      startSyncLoop();
    })();

    return () => {
      cancelled = true;
      syncLoopRef.current?.stop();
      syncLoopRef.current = null;
      cryptoRef.current?.close();
      cryptoRef.current = null;
    };
  }, [session]);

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
      params: { username: string; password: string; registrationToken?: string },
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

      try {
        const profile = await fetchUserProfile(newSession, newSession.userId);
        newSession.displayName = profile.displayname;
        newSession.avatarMxcUrl = profile.avatar_url;
      } catch {
        // Optional profile lookup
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

    saveSession(newSession);
    setRooms({});
    setActiveRoomId(null);
    setSession(newSession);
  }, []);

  const signOut = useCallback(async () => {
    closeAllNotifications();
    syncLoopRef.current?.stop();
    cryptoRef.current?.close();
    cryptoRef.current = null;
    cryptoStateRef.current = 'initializing';
    joinedMembersCacheRef.current.clear();
    notifiedEventIdsRef.current.clear();
    if (session) {
      await logoutSession(session);
    }
    saveSession(null);
    clearMediaObjectUrlCache();
    directRoomIdsRef.current = new Set();
    lastReadSentRef.current = {};
    setCryptoStatus({ state: 'idle' });
    setSession(null);
    setRooms({});
    setActiveRoomId(null);
    setReplyToMessage(null);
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
      applyMentionsToContent(content, body, mentions);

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

      const optimistic: ChatMessage = {
        id: txnId,
        txnId,
        roomId,
        senderId: session.userId,
        timestamp: Date.now(),
        type: 'message',
        msgtype: 'm.text',
        body: trimmed,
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
    ) => {
      if (!session) return;
      const isEncryptedRoom = Boolean(roomsRef.current[roomId]?.encryption.isEncrypted);

      try {
        let fileToUpload = file;
        let encryptedFileMeta: MatrixEncryptedFile | undefined;

        if (isEncryptedRoom) {
          const crypto = cryptoRef.current;
          if (!crypto || crypto.isClosed()) {
            throw new Error('Matrix E2EE engine is not ready');
          }
          const { encryptMediaAttachment } = await import('../api/matrix/crypto');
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
            }),
          );

          const bodyText = caption.trim() || file.name;
          const content: MatrixMessageContent = {
            msgtype,
            body: bodyText,
            filename: file.name,
            file: encryptedFileMeta,
            info: mediaInfo,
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
              isEncryptedOrigin: true,
              status: 'sent',
              uploadProgress: undefined,
              errorMessage: undefined,
              retryPayload: undefined,
            }),
          );
          return;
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
          }),
        );

        const bodyText = caption.trim() || file.name;
        const content: MatrixMessageContent = {
          msgtype,
          body: bodyText,
          filename: file.name,
          url: uploadRes.content_uri,
          info: mediaInfo,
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
    ) => {
      if (!session || attachments.length === 0) return;
      setReplyToMessage(null);

      // Insert optimistic cards immediately for all selected attachments
      const jobs = attachments.map((att, index) => {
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
        );
      }
    },
    [session, insertOptimisticMessage, dispatchMediaPayload],
  );

  const retryMessage = useCallback(
    async (roomId: string, messageId: string) => {
      const room = rooms[roomId];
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
    [rooms, updateRoomMessage, dispatchMediaPayload, dispatchTextPayload],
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
      const room = rooms[roomId];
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
        const olderMessages = (res.chunk || [])
          .map((ev) => timelineEventToChatMessage(roomId, ev, decryptedLookup))
          .filter((m): m is ChatMessage => m !== null);

        setRooms((prev) => {
          const current = prev[roomId];
          if (!current) return prev;
          const existingIds = new Set(current.messages.map((m) => m.id));
          const uniqueOlder = olderMessages.filter((m) => !existingIds.has(m.id));
          const merged = [...uniqueOlder, ...current.messages].sort(
            (a, b) => a.timestamp - b.timestamp,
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
    [session, rooms, pushToast],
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

      // 1. Open existing linked room if already joined
      if (personalNotesRoomId && rooms[personalNotesRoomId]?.membership === 'join') {
        setActiveRoomId(personalNotesRoomId);
        setReplyToMessage(null);
        return personalNotesRoomId;
      }

      // 2. Check for an existing solo room created previously with the Personal Assistant title
      const existingSolo = Object.values(rooms).find((r) => {
        if (r.membership !== 'join') return false;
        const joinedOthers = Object.values(r.members).filter(
          (m) => m.userId !== session.userId && (m.membership === 'join' || m.membership === 'invite'),
        );
        if (joinedOthers.length > 0 || r.memberCount > 1) return false;
        const n = r.name.trim().toLowerCase();
        return n === '个人助手' || n === 'personal assistant' || n === 'personal notes';
      });

      if (existingSolo) {
        saveStoredPersonalNotesRoomId(session.userId, existingSolo.roomId);
        setPersonalNotesRoomId(existingSolo.roomId);
        setActiveRoomId(existingSolo.roomId);
        setReplyToMessage(null);
        void putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
          room_id: existingSolo.roomId,
        }).catch(() => {
          // Best effort
        });
        return existingSolo.roomId;
      }

      // 3. Create a dedicated private self-chat room on the Matrix homeserver
      setIsOpeningPersonalNotes(true);
      try {
        const res = await createRoom(session, {
          name: labels.name,
          topic: labels.topic,
          isPrivate: true,
          enableEncryption: false,
        });
        const newRoomId = res.room_id;
        saveStoredPersonalNotesRoomId(session.userId, newRoomId);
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

        void putUserAccountData(session, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, {
          room_id: newRoomId,
        }).catch(() => {
          // Best effort persistence in account_data
        });

        return newRoomId;
      } finally {
        setIsOpeningPersonalNotes(false);
      }
    },
    [session, personalNotesRoomId, rooms],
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
      if (roomId === personalNotesRoomId) {
        saveStoredPersonalNotesRoomId(session.userId, null);
        setPersonalNotesRoomId(null);
      }
      setRooms((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      setActiveRoomId((prev) => (prev === roomId ? null : prev));
    },
    [session, personalNotesRoomId],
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
                  displayName: nextDisplayName || selfMember.displayName,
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

  const closeLightbox = useCallback(() => setLightboxItem(null), []);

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
      lightboxItem,
      toasts,
      signInWithPassword,
      signInWithToken,
      registerAndSignIn,
      signOut,
      reconnectSync,
      selectRoom,
      setReplyToMessage,
      openLightbox: setLightboxItem,
      closeLightbox,
      pushToast,
      dismissToast,
      sendText,
      sendAttachments,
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
      sendAttachments,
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
    ],
  );

  return (
    <SessionContext.Provider value={session}>
      <OpenLightboxContext.Provider value={setLightboxItem}>
        <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
      </OpenLightboxContext.Provider>
    </SessionContext.Provider>
  );
};

export function useSession(): MatrixSession | null {
  return useContext(SessionContext);
}

export function useOpenLightbox(): (item: LightboxItem) => void {
  return useContext(OpenLightboxContext);
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return ctx;
}
