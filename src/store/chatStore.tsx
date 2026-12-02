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
  DirectoryUser,
  LightboxItem,
  MatrixMessageContent,
  MatrixSession,
  PendingAttachment,
  RoomJoinRule,
  SyncStatus,
  ToastMessage,
} from '../types';
import {
  MatrixSyncLoop,
  buildMediaInfoFromAttachment,
  clearMediaObjectUrlCache,
  createRoom,
  discoverHomeserver,
  extractDirectRoomIds,
  fetchRoomHistory,
  fetchUserProfile,
  fetchWhoAmI,
  inviteUserToRoomApi,
  joinRoom,
  kindToMatrixMsgType,
  leaveRoom,
  loginWithPassword,
  logoutSession,
  mergeSyncIntoRooms,
  registerUser,
  searchUserDirectoryApi,
  sendReadReceipt,
  sendRoomMessage,
  setRoomStateEvent,
  timelineEventToChatMessage,
  updateUserAvatarUrl,
  updateUserDisplayName,
  uploadMediaWithProgress,
} from '../api/matrix';

const SESSION_STORAGE_KEY = 'continuwuity_session_v1';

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

interface ChatContextValue {
  session: MatrixSession | null;
  isRestoringSession: boolean;
  rooms: Record<string, ChatRoom>;
  activeRoomId: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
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
  sendText: (roomId: string, body: string, replyToEventId?: string) => Promise<void>;
  sendAttachments: (
    roomId: string,
    attachments: PendingAttachment[],
    caption: string,
    replyToEventId?: string,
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

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<MatrixSession | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [rooms, setRooms] = useState<Record<string, ChatRoom>>({});
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [replyToMessage, setReplyToMessage] = useState<ChatMessage | null>(null);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const syncLoopRef = useRef<MatrixSyncLoop | null>(null);
  const directRoomIdsRef = useRef<Set<string>>(new Set());
  const lastReadSentRef = useRef<Record<string, string>>({});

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

  // Manage /sync long-polling loop whenever session changes
  useEffect(() => {
    if (!session) {
      syncLoopRef.current?.stop();
      syncLoopRef.current = null;
      setSyncStatus('idle');
      setSyncError(null);
      return;
    }

    const loop = new MatrixSyncLoop(session, {
      onStatusChange: (status, errMsg) => {
        setSyncStatus(status);
        setSyncError(errMsg || null);
      },
      onSyncData: (res) => {
        const updatedDirects = extractDirectRoomIds(res);
        if (updatedDirects) {
          directRoomIdsRef.current = updatedDirects;
        }
        setRooms((prev) =>
          mergeSyncIntoRooms(prev, res, session.userId, directRoomIdsRef.current),
        );
      },
      onAuthExpired: () => {
        saveSession(null);
        clearMediaObjectUrlCache();
        setSession(null);
        setRooms({});
        setActiveRoomId(null);
      },
    });

    syncLoopRef.current = loop;
    loop.start();

    return () => {
      loop.stop();
      syncLoopRef.current = null;
    };
  }, [session]);

  // Automatically send read receipts for the active joined room when visible
  useEffect(() => {
    if (!session || !activeRoomId) return;
    const room = rooms[activeRoomId];
    if (!room || room.membership !== 'join') return;

    const latestConfirmed = [...room.messages]
      .reverse()
      .find((m) => m.status === 'sent' && !m.id.startsWith('cw_'));
    if (!latestConfirmed) return;

    if (lastReadSentRef.current[activeRoomId] === latestConfirmed.id) return;
    if (document.visibilityState === 'hidden') return;

    lastReadSentRef.current[activeRoomId] = latestConfirmed.id;
    void sendReadReceipt(session, activeRoomId, latestConfirmed.id).catch(() => {
      // Non-fatal
    });
  }, [session, activeRoomId, rooms]);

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
    syncLoopRef.current?.stop();
    if (session) {
      await logoutSession(session);
    }
    saveSession(null);
    clearMediaObjectUrlCache();
    directRoomIdsRef.current = new Set();
    lastReadSentRef.current = {};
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

  const dispatchTextPayload = useCallback(
    async (roomId: string, txnId: string, body: string, replyToEventId?: string) => {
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

      try {
        const res = await sendRoomMessage(session, roomId, txnId, content);
        updateRoomMessage(
          roomId,
          (m) => m.txnId === txnId || m.id === txnId,
          (m) => ({
            ...m,
            id: res.event_id,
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
    [session, updateRoomMessage],
  );

  const sendText = useCallback(
    async (roomId: string, body: string, replyToEventId?: string) => {
      if (!session) return;
      const trimmed = body.trim();
      if (!trimmed) return;
      const txnId = createTxnId();

      const optimistic: ChatMessage = {
        id: txnId,
        txnId,
        roomId,
        senderId: session.userId,
        timestamp: Date.now(),
        type: 'message',
        msgtype: 'm.text',
        body: trimmed,
        replyToEventId,
        status: 'sending',
        retryPayload: {
          body: trimmed,
          replyToEventId,
        },
      };

      insertOptimisticMessage(roomId, optimistic);
      setReplyToMessage(null);
      await dispatchTextPayload(roomId, txnId, trimmed, replyToEventId);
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
    ) => {
      if (!session) return;
      try {
        const uploadRes = await uploadMediaWithProgress(session, file, (progress) => {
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

        const content: MatrixMessageContent = {
          msgtype,
          body: caption.trim() || file.name,
          filename: file.name,
          url: uploadRes.content_uri,
          info: mediaInfo,
        };
        if (replyToEventId) {
          content['m.relates_to'] = {
            'm.in_reply_to': { event_id: replyToEventId },
          };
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
    [session, updateRoomMessage],
  );

  const sendAttachments = useCallback(
    async (
      roomId: string,
      attachments: PendingAttachment[],
      caption: string,
      replyToEventId?: string,
    ) => {
      if (!session || attachments.length === 0) return;
      setReplyToMessage(null);

      // Insert optimistic cards immediately for all selected attachments
      const jobs = attachments.map((att, index) => {
        const txnId = createTxnId();
        const msgtype = kindToMatrixMsgType(att.kind);
        const mediaInfo = buildMediaInfoFromAttachment(att);
        const itemCaption = index === 0 ? caption.trim() : '';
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
          status: 'uploading',
          uploadProgress: 1,
          retryPayload: {
            body: itemCaption,
            file: att.file,
            replyToEventId: index === 0 ? replyToEventId : undefined,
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
        const olderMessages = (res.chunk || [])
          .map((ev) => timelineEventToChatMessage(roomId, ev))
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

  const enableRoomEncryption = useCallback(
    async (roomId: string) => {
      if (!session) throw new Error('Not signed in');
      await setRoomStateEvent(session, roomId, 'm.room.encryption', {
        algorithm: 'm.megolm.v1.aes-sha2',
      });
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
              deviceKeyStatus: 'unverified-web-session',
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

  const value = useMemo<ChatContextValue>(
    () => ({
      session,
      isRestoringSession,
      rooms,
      activeRoomId,
      syncStatus,
      syncError,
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
      closeLightbox: () => setLightboxItem(null),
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
      syncStatus,
      syncError,
      replyToMessage,
      lightboxItem,
      toasts,
      signInWithPassword,
      signInWithToken,
      registerAndSignIn,
      signOut,
      reconnectSync,
      selectRoom,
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
      enableRoomEncryption,
      leaveActiveRoom,
      updateMyProfile,
      updateRoomSettings,
      inviteUserToRoom,
      searchDirectoryUsers,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return ctx;
}
