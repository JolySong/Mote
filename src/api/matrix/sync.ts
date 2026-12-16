import type {
  ChatMessage,
  ChatRoom,
  CustomEmoteItem,
  MatrixEncryptedContent,
  MatrixMessageContent,
  MatrixSession,
  MatrixStateEvent,
  MatrixSyncJoinedRoom,
  MatrixSyncResponse,
  MatrixTimelineEvent,
  RoomEncryptionState,
  RoomMember,
  SyncStatus,
} from '../../types';
import { MatrixApiError, PERSONAL_NOTES_ACCOUNT_DATA_TYPE, syncOnce } from './client';
import {
  USER_EMOTES_ACCOUNT_DATA_TYPE,
  extractCustomEmotesFromHtml,
  parseUserEmotesAccountData,
} from './emotes';
import type { DecryptEventResult } from './crypto';

export type DecryptedEventLookup = Map<string, DecryptEventResult>;

export function formatMatrixLocalpart(userId: string): string {
  if (!userId.startsWith('@')) return userId;
  const colonIdx = userId.indexOf(':');
  return colonIdx > 1 ? userId.slice(1, colonIdx) : userId.slice(1);
}

const DEFAULT_ASSISTANT_NAMES = new Set([
  '个人助手',
  'personal assistant',
  'personal notes',
]);

export function isExplicitAssistantRoomName(name?: string): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return Boolean(normalized) && DEFAULT_ASSISTANT_NAMES.has(normalized);
}

export function isDefaultAssistantRoomName(name?: string): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return !normalized || DEFAULT_ASSISTANT_NAMES.has(normalized);
}

export function resolvePersonalAssistantName(
  roomName: string | undefined,
  localizedDefault: string,
): string {
  return isDefaultAssistantRoomName(roomName) ? localizedDefault : roomName!.trim();
}

export function isSoloRoom(room: ChatRoom, selfUserId: string): boolean {
  if (room.membership !== 'join') return false;
  if (room.memberCount > 1) return false;
  for (const m of Object.values(room.members)) {
    if (m.userId !== selfUserId && (m.membership === 'join' || m.membership === 'invite')) {
      return false;
    }
  }
  return true;
}

export function isPersonalAssistantCandidate(
  room: ChatRoom,
  selfUserId: string,
  preferredRoomId?: string | null,
): boolean {
  if (!isSoloRoom(room, selfUserId)) return false;
  if (room.isPersonalNotes) return true;
  if (isExplicitAssistantRoomName(room.name)) return true;
  if (preferredRoomId && room.roomId === preferredRoomId) return true;
  return false;
}

export function pickCanonicalPersonalAssistant(
  rooms: Record<string, ChatRoom>,
  selfUserId: string,
  preferredRoomId?: string | null,
): { canonical: ChatRoom | null; duplicates: ChatRoom[] } {
  const candidates = Object.values(rooms).filter((r) =>
    isPersonalAssistantCandidate(r, selfUserId, preferredRoomId),
  );
  if (candidates.length === 0) {
    return { canonical: null, duplicates: [] };
  }

  candidates.sort((a, b) => {
    const aHasMessages = a.messages.length > 0 ? 1 : 0;
    const bHasMessages = b.messages.length > 0 ? 1 : 0;
    if (aHasMessages !== bHasMessages) return bHasMessages - aHasMessages;

    if (aHasMessages === 1) {
      if (a.lastActivityTs !== b.lastActivityTs) {
        return b.lastActivityTs - a.lastActivityTs;
      }
      if (a.messages.length !== b.messages.length) {
        return b.messages.length - a.messages.length;
      }
    }

    const aPreferred = preferredRoomId && a.roomId === preferredRoomId ? 1 : 0;
    const bPreferred = preferredRoomId && b.roomId === preferredRoomId ? 1 : 0;
    if (aPreferred !== bPreferred) return bPreferred - aPreferred;

    const aMarked = a.isPersonalNotes ? 1 : 0;
    const bMarked = b.isPersonalNotes ? 1 : 0;
    if (aMarked !== bMarked) return bMarked - aMarked;

    return a.roomId.localeCompare(b.roomId);
  });

  return {
    canonical: candidates[0],
    duplicates: candidates.slice(1),
  };
}

export function stripReplyFallback(body: string, hasReply: boolean): string {
  if (!hasReply || !body.startsWith('> ')) return body;
  const lines = body.split('\n');
  let idx = 0;
  while (idx < lines.length && lines[idx].startsWith('>')) {
    idx += 1;
  }
  if (idx < lines.length && lines[idx].trim() === '') {
    idx += 1;
  }
  const stripped = lines.slice(idx).join('\n').trimStart();
  return stripped || body;
}

export function timelineEventToChatMessage(
  roomId: string,
  ev: MatrixTimelineEvent,
  decryptedEvents?: DecryptedEventLookup,
): ChatMessage | null {
  if (ev.unsigned?.redacted_because) {
    return null;
  }

  let effectiveEvent = ev;
  let isEncryptedOrigin = false;
  let encryptionMeta:
    | {
        algorithm?: string;
        sessionId?: string;
        deviceId?: string;
      }
    | undefined;

  if (ev.type === 'm.room.encrypted') {
    const enc = ev.content as MatrixEncryptedContent;
    encryptionMeta = {
      algorithm: enc.algorithm || 'm.megolm.v1.aes-sha2',
      sessionId: enc.session_id,
      deviceId: enc.device_id,
    };

    const decrypted = decryptedEvents?.get(ev.event_id);
    if (decrypted && decrypted.ok) {
      effectiveEvent = decrypted.decryptedEvent;
      isEncryptedOrigin = true;
    } else {
      return {
        id: ev.event_id,
        txnId: ev.unsigned?.transaction_id,
        roomId,
        senderId: ev.sender,
        timestamp: ev.origin_server_ts || Date.now(),
        type: 'encrypted',
        msgtype: 'm.room.encrypted',
        body: '',
        isEncryptedOrigin: true,
        rawEncryptedEvent: ev,
        decryptionError: decrypted && !decrypted.ok ? decrypted.error : undefined,
        encryptionAlgorithm: encryptionMeta.algorithm,
        encryptionSessionId: encryptionMeta.sessionId,
        encryptionDeviceId: encryptionMeta.deviceId,
        status: 'sent',
      };
    }
  }

  if (effectiveEvent.type !== 'm.room.message' && effectiveEvent.type !== 'm.sticker') {
    return null;
  }

  const isStickerEvent = effectiveEvent.type === 'm.sticker';
  const content = effectiveEvent.content as unknown as MatrixMessageContent;
  // m.replace edits are applied in-place to their target message rather than rendered as separate rows
  if (
    !isStickerEvent &&
    content['m.relates_to']?.rel_type === 'm.replace' &&
    content['m.relates_to']?.event_id
  ) {
    return null;
  }

  const replyToEventId = content['m.relates_to']?.['m.in_reply_to']?.event_id;
  const rawBody = typeof content.body === 'string' ? content.body : '';
  const body = isStickerEvent
    ? rawBody || 'Sticker'
    : stripReplyFallback(rawBody, Boolean(replyToEventId));

  const customEmotes =
    !isStickerEvent &&
    content.format === 'org.matrix.custom.html' &&
    typeof content.formatted_body === 'string'
      ? extractCustomEmotesFromHtml(content.formatted_body)
      : undefined;

  const rawMentions = content['m.mentions'];
  const mentionUserIds = Array.isArray(rawMentions?.user_ids)
    ? rawMentions.user_ids.filter((id): id is string => typeof id === 'string')
    : undefined;
  const mentionRoom = rawMentions?.room === true ? true : undefined;
  const mentions =
    (mentionUserIds && mentionUserIds.length > 0) || mentionRoom
      ? {
          userIds: mentionUserIds,
          room: mentionRoom,
        }
      : undefined;

  const encryptedFile =
    content.file && typeof content.file.url === 'string' ? content.file : undefined;
  const resolvedMxcUrl =
    typeof content.url === 'string' ? content.url : encryptedFile?.url;

  return {
    id: ev.event_id,
    txnId: ev.unsigned?.transaction_id || effectiveEvent.unsigned?.transaction_id,
    roomId,
    senderId: ev.sender,
    timestamp: ev.origin_server_ts || effectiveEvent.origin_server_ts || Date.now(),
    type: !isStickerEvent && content.msgtype === 'm.notice' ? 'notice' : 'message',
    msgtype: isStickerEvent ? 'm.sticker' : content.msgtype || 'm.text',
    body,
    customEmotes,
    filename: typeof content.filename === 'string' ? content.filename : undefined,
    mxcUrl: resolvedMxcUrl,
    encryptedFile,
    mediaInfo: content.info,
    isEncryptedOrigin,
    encryptionAlgorithm: encryptionMeta?.algorithm,
    encryptionSessionId: encryptionMeta?.sessionId,
    encryptionDeviceId: encryptionMeta?.deviceId,
    replyToEventId,
    mentions,
    status: 'sent',
  };
}

function createEmptyRoom(roomId: string, membership: 'join' | 'invite'): ChatRoom {
  return {
    roomId,
    name: '',
    isDirect: false,
    membership,
    memberCount: 0,
    members: {},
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
  };
}

function applyStateEvent(
  room: ChatRoom,
  ev: MatrixStateEvent,
  deviceKeyStatus: RoomEncryptionState['deviceKeyStatus'] = 'ready',
): void {
  const content = ev.content || {};
  switch (ev.type) {
    case 'm.room.name': {
      if (typeof content.name === 'string') {
        room.name = content.name.trim();
      }
      break;
    }
    case 'm.room.canonical_alias': {
      if (typeof content.alias === 'string') {
        room.canonicalAlias = content.alias;
      }
      break;
    }
    case 'm.room.topic': {
      if (typeof content.topic === 'string') {
        room.topic = content.topic;
      }
      break;
    }
    case 'm.room.avatar': {
      room.avatarMxcUrl = typeof content.url === 'string' && content.url ? content.url : undefined;
      break;
    }
    case 'm.room.join_rules': {
      if (typeof content.join_rule === 'string') {
        room.joinRule = content.join_rule as ChatRoom['joinRule'];
      }
      break;
    }
    case 'm.room.encryption': {
      room.encryption = {
        isEncrypted: true,
        algorithm:
          typeof content.algorithm === 'string' ? content.algorithm : 'm.megolm.v1.aes-sha2',
        rotationPeriodMs:
          typeof content.rotation_period_ms === 'number'
            ? content.rotation_period_ms
            : undefined,
        deviceKeyStatus: deviceKeyStatus === 'not-encrypted' ? 'ready' : deviceKeyStatus,
      };
      break;
    }
    case 'm.room.member': {
      const targetUserId = ev.state_key;
      if (!targetUserId) break;
      const membership = content.membership as RoomMember['membership'] | undefined;
      if (!membership) break;
      const existing = room.members[targetUserId];
      room.members[targetUserId] = {
        userId: targetUserId,
        displayName:
          typeof content.displayname === 'string' && content.displayname.trim()
            ? content.displayname.trim()
            : existing?.displayName || formatMatrixLocalpart(targetUserId),
        avatarMxcUrl:
          typeof content.avatar_url === 'string' ? content.avatar_url : existing?.avatarMxcUrl,
        membership,
      };
      break;
    }
    case PERSONAL_NOTES_ACCOUNT_DATA_TYPE: {
      room.isPersonalNotes = content.enabled !== false;
      break;
    }
    default:
      break;
  }
}

function resolveRoomDisplayName(
  room: ChatRoom,
  selfUserId: string,
  heroes?: string[],
): string {
  if (room.name) return room.name;
  if (room.canonicalAlias) return room.canonicalAlias;

  const candidateIds = (heroes && heroes.length > 0 ? heroes : Object.keys(room.members)).filter(
    (id) => id !== selfUserId && room.members[id]?.membership !== 'leave',
  );
  if (candidateIds.length > 0) {
    const names = candidateIds
      .slice(0, 3)
      .map((id) => room.members[id]?.displayName || formatMatrixLocalpart(id));
    return names.join(', ');
  }
  return '';
}

export interface TimelineEditPatch {
  targetEventId: string;
  body: string;
  editedAt: number;
  senderId: string;
}

export interface TimelineReactionPatch {
  eventId: string;
  targetEventId: string;
  key: string;
  senderId: string;
}

export function extractTimelineRelations(
  ev: MatrixTimelineEvent,
  decryptedEvents?: DecryptedEventLookup,
): { edit?: TimelineEditPatch; reaction?: TimelineReactionPatch } {
  if (ev.unsigned?.redacted_because) return {};

  let effectiveEvent = ev;
  if (ev.type === 'm.room.encrypted') {
    const decrypted = decryptedEvents?.get(ev.event_id);
    if (!decrypted || !decrypted.ok) return {};
    effectiveEvent = decrypted.decryptedEvent;
  }

  if (effectiveEvent.type === 'm.room.message') {
    const content = effectiveEvent.content as unknown as MatrixMessageContent;
    const rel = content['m.relates_to'];
    if (rel?.rel_type === 'm.replace' && typeof rel.event_id === 'string') {
      const newContent = content['m.new_content'];
      const rawNewBody =
        typeof newContent?.body === 'string'
          ? newContent.body
          : typeof content.body === 'string'
            ? content.body.replace(/^\s*\*\s?/, '')
            : '';
      return {
        edit: {
          targetEventId: rel.event_id,
          body: rawNewBody,
          editedAt: ev.origin_server_ts || effectiveEvent.origin_server_ts || Date.now(),
          senderId: ev.sender,
        },
      };
    }
  }

  if (effectiveEvent.type === 'm.reaction') {
    const rel = (effectiveEvent.content?.['m.relates_to'] || {}) as {
      rel_type?: string;
      event_id?: string;
      key?: string;
    };
    if (
      rel.rel_type === 'm.annotation' &&
      typeof rel.event_id === 'string' &&
      typeof rel.key === 'string' &&
      rel.key.trim()
    ) {
      return {
        reaction: {
          eventId: ev.event_id,
          targetEventId: rel.event_id,
          key: rel.key,
          senderId: ev.sender,
        },
      };
    }
  }

  return {};
}

export function applyRelationsAndRedactions(
  messages: ChatMessage[],
  edits: TimelineEditPatch[],
  reactions: TimelineReactionPatch[],
  redactedEventIds: Set<string>,
): ChatMessage[] {
  let result = messages;
  const ensureMutable = () => {
    if (result === messages) {
      result = [...messages];
    }
    return result;
  };

  if (redactedEventIds.size > 0) {
    const hasRemovedMessage = result.some((msg) => redactedEventIds.has(msg.id));
    if (hasRemovedMessage) {
      const filtered: ChatMessage[] = [];
      for (const msg of result) {
        if (redactedEventIds.has(msg.id)) {
          if (msg.localPreviewUrl) {
            URL.revokeObjectURL(msg.localPreviewUrl);
          }
          continue;
        }
        filtered.push(msg);
      }
      result = filtered;
    }

    for (let i = 0; i < result.length; i++) {
      const msg = result[i];
      // Check if any redacted event was a reaction on this message
      if (msg.reactions) {
        let reactionChanged = false;
        const nextReactions: NonNullable<ChatMessage['reactions']> = {};
        for (const [key, group] of Object.entries(msg.reactions)) {
          const nextEventIds: Record<string, string> = {};
          const nextUsers: string[] = [];
          for (const uid of group.users) {
            const evId = group.eventIds[uid];
            if (evId && redactedEventIds.has(evId)) {
              reactionChanged = true;
            } else {
              nextUsers.push(uid);
              if (evId) nextEventIds[uid] = evId;
            }
          }
          if (nextUsers.length > 0) {
            nextReactions[key] = { key, users: nextUsers, eventIds: nextEventIds };
          }
        }
        if (reactionChanged) {
          ensureMutable()[i] = {
            ...msg,
            reactions: Object.keys(nextReactions).length > 0 ? nextReactions : undefined,
          };
        }
      }
    }
  }

  if (edits.length > 0) {
    for (const patch of edits) {
      const idx = result.findIndex((m) => m.id === patch.targetEventId);
      if (idx === -1) continue;
      const target = result[idx];
      if (target.senderId !== patch.senderId || target.type === 'redacted') continue;
      if (target.editedAt && target.editedAt > patch.editedAt) continue;
      if (target.body === patch.body && target.isEdited) continue;
      ensureMutable()[idx] = {
        ...target,
        body: patch.body,
        isEdited: true,
        editedAt: patch.editedAt,
      };
    }
  }

  if (reactions.length > 0) {
    for (const r of reactions) {
      if (redactedEventIds.has(r.eventId)) continue;
      const idx = result.findIndex((m) => m.id === r.targetEventId);
      if (idx === -1) continue;
      const target = result[idx];
      if (target.type === 'redacted') continue;
      const prevReactions = target.reactions || {};
      const prevGroup = prevReactions[r.key];
      if (prevGroup && prevGroup.eventIds[r.senderId] === r.eventId) continue;

      const nextUsers = prevGroup?.users.includes(r.senderId)
        ? prevGroup.users
        : [...(prevGroup?.users || []), r.senderId];
      const nextEventIds = { ...(prevGroup?.eventIds || {}), [r.senderId]: r.eventId };

      ensureMutable()[idx] = {
        ...target,
        reactions: {
          ...prevReactions,
          [r.key]: {
            key: r.key,
            users: nextUsers,
            eventIds: nextEventIds,
          },
        },
      };
    }
  }

  return result;
}

function mergeTimelineMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
  edits: TimelineEditPatch[],
  reactions: TimelineReactionPatch[],
  redactedEventIds: Set<string>,
): ChatMessage[] {
  const next = [...existing];

  for (const item of incoming) {
    // Reconcile optimistic message by transaction_id or event_id
    const matchIndex = next.findIndex(
      (m) =>
        m.id === item.id ||
        (item.txnId && m.txnId && m.txnId === item.txnId),
    );
    if (matchIndex >= 0) {
      const prev = next[matchIndex];
      if (prev.localPreviewUrl) {
        URL.revokeObjectURL(prev.localPreviewUrl);
      }
      next[matchIndex] = {
        ...item,
        isEdited: item.isEdited ?? prev.isEdited,
        editedAt: item.editedAt ?? prev.editedAt,
        reactions: item.reactions ?? prev.reactions,
        status: 'sent',
      };
    } else {
      next.push(item);
    }
  }

  next.sort((a, b) => a.timestamp - b.timestamp);
  return applyRelationsAndRedactions(next, edits, reactions, redactedEventIds);
}

export function extractDirectRoomIds(sync: MatrixSyncResponse): Set<string> | null {
  const events = sync.account_data?.events;
  if (!events) return null;
  const directEv = events.find((e) => e.type === 'm.direct');
  if (!directEv || !directEv.content) return null;
  const ids = new Set<string>();
  for (const val of Object.values(directEv.content)) {
    if (Array.isArray(val)) {
      for (const id of val) {
        if (typeof id === 'string') ids.add(id);
      }
    }
  }
  return ids;
}

export function extractPersonalNotesRoomId(sync: MatrixSyncResponse): string | null {
  const events = sync.account_data?.events;
  if (!events) return null;
  const notesEv = events.find((e) => e.type === PERSONAL_NOTES_ACCOUNT_DATA_TYPE);
  if (!notesEv || !notesEv.content) return null;
  const roomId = notesEv.content.room_id;
  return typeof roomId === 'string' && roomId.startsWith('!') ? roomId : null;
}

export function extractUserEmotes(sync: MatrixSyncResponse): CustomEmoteItem[] | null {
  const events = sync.account_data?.events;
  if (!events) return null;
  const emotesEv = events.find((e) => e.type === USER_EMOTES_ACCOUNT_DATA_TYPE);
  if (!emotesEv || !emotesEv.content) return null;
  return parseUserEmotesAccountData(emotesEv.content);
}

export interface MergeSyncOptions {
  isInitialSync?: boolean;
  activeRoomId?: string | null;
  isWindowVisible?: boolean;
}

export function mergeSyncIntoRooms(
  prevRooms: Record<string, ChatRoom>,
  sync: MatrixSyncResponse,
  selfUserId: string,
  directRoomIds: Set<string>,
  decryptedEvents?: DecryptedEventLookup,
  deviceKeyStatus: RoomEncryptionState['deviceKeyStatus'] = 'ready',
  options?: MergeSyncOptions,
): Record<string, ChatRoom> {
  let nextRooms: Record<string, ChatRoom> = prevRooms;
  const ensureClonedRooms = () => {
    if (nextRooms === prevRooms) {
      nextRooms = { ...prevRooms };
    }
    return nextRooms;
  };

  // Remove rooms we left
  if (sync.rooms?.leave) {
    for (const leftId of Object.keys(sync.rooms.leave)) {
      if (leftId in nextRooms) {
        delete ensureClonedRooms()[leftId];
      }
    }
  }

  // Handle invites
  if (sync.rooms?.invite) {
    for (const [roomId, invited] of Object.entries(sync.rooms.invite)) {
      const prevRoom = nextRooms[roomId];
      const base = prevRoom
        ? { ...prevRoom, members: { ...prevRoom.members } }
        : createEmptyRoom(roomId, 'invite');
      base.membership = 'invite';
      for (const ev of invited.invite_state?.events || []) {
        applyStateEvent(base, ev, deviceKeyStatus);
        if (ev.type === 'm.room.member' && ev.state_key === selfUserId) {
          base.inviterId = ev.sender;
        }
      }
      base.name = resolveRoomDisplayName(base, selfUserId);
      base.lastActivityTs = base.lastActivityTs || Date.now();
      ensureClonedRooms()[roomId] = base;
    }
  }

  // Handle joined rooms
  if (sync.rooms?.join) {
    for (const [roomId, joined] of Object.entries(sync.rooms.join)) {
      const existing = nextRooms[roomId];
      const stateEvents = joined.state?.events || [];
      const timelineEvents = joined.timeline?.events || [];
      const ephemeralEvents = joined.ephemeral?.events || [];

      const hasMemberChanges =
        !existing ||
        stateEvents.some((ev) => ev.type === 'm.room.member') ||
        timelineEvents.some((ev) => ev.type === 'm.room.member' && ev.state_key !== undefined);
      const hasReceiptEvents = ephemeralEvents.some((ev) => ev.type === 'm.receipt');
      const hasEncryptionEvent =
        !existing ||
        stateEvents.some((ev) => ev.type === 'm.room.encryption') ||
        timelineEvents.some((ev) => ev.type === 'm.room.encryption' && ev.state_key !== undefined);

      const room: ChatRoom = existing
        ? {
            ...existing,
            members: hasMemberChanges ? { ...existing.members } : existing.members,
            readReceipts: hasReceiptEvents ? { ...existing.readReceipts } : existing.readReceipts,
            encryption: hasEncryptionEvent ? { ...existing.encryption } : existing.encryption,
          }
        : createEmptyRoom(roomId, 'join');

      room.membership = 'join';
      room.isDirect = directRoomIds.has(roomId);

      // Apply state events
      for (const ev of stateEvents) {
        applyStateEvent(room, ev, deviceKeyStatus);
      }

      // Apply timeline events (state, messages, edits, reactions, redactions)
      const incomingMessages: ChatMessage[] = [];
      const incomingEdits: TimelineEditPatch[] = [];
      const incomingReactions: TimelineReactionPatch[] = [];
      const redactedIds = new Set<string>();
      for (const ev of timelineEvents) {
        if (ev.state_key !== undefined) {
          applyStateEvent(room, ev as unknown as MatrixStateEvent, deviceKeyStatus);
        }
        if (ev.type === 'm.room.redaction') {
          const targetId =
            (ev as unknown as { redacts?: string }).redacts ||
            (typeof ev.content?.redacts === 'string' ? ev.content.redacts : undefined);
          if (targetId) redactedIds.add(targetId);
        }
        const rels = extractTimelineRelations(ev, decryptedEvents);
        if (rels.edit) incomingEdits.push(rels.edit);
        if (rels.reaction) incomingReactions.push(rels.reaction);

        const msg = timelineEventToChatMessage(roomId, ev, decryptedEvents);
        if (msg) {
          incomingMessages.push(msg);
        }
      }

      let newIncomingFromOthers = 0;
      let hasNewSelfMessage = false;
      if (incomingMessages.length > 0) {
        const existingIds = new Set((existing?.messages || []).map((m) => m.id));
        for (const msg of incomingMessages) {
          if (existingIds.has(msg.id)) continue;
          if (msg.senderId === selfUserId) {
            hasNewSelfMessage = true;
          } else if (msg.type !== 'redacted') {
            newIncomingFromOthers += 1;
          }
        }
      }

      if (
        incomingMessages.length > 0 ||
        incomingEdits.length > 0 ||
        incomingReactions.length > 0 ||
        redactedIds.size > 0
      ) {
        room.messages = mergeTimelineMessages(
          room.messages,
          incomingMessages,
          incomingEdits,
          incomingReactions,
          redactedIds,
        );
      }

      if (joined.timeline?.prev_batch && !room.prevBatch) {
        room.prevBatch = joined.timeline.prev_batch;
      }
      if (options?.isInitialSync && joined.timeline) {
        if (joined.timeline.limited === false) {
          room.isTimelineComplete = true;
        } else if (joined.timeline.limited === true) {
          room.isTimelineComplete = false;
        }
      }

      // Summary counts & hero name resolution
      const joinedCount = joined.summary?.['m.joined_member_count'];
      if (typeof joinedCount === 'number') {
        room.memberCount = joinedCount;
      } else if (hasMemberChanges) {
        let activeCount = 0;
        for (const m of Object.values(room.members)) {
          if (m.membership === 'join') activeCount += 1;
        }
        if (activeCount > 0) {
          room.memberCount = Math.max(room.memberCount, activeCount);
        }
      }

      if (!existing || hasMemberChanges || stateEvents.length > 0 || joined.summary?.['m.heroes']) {
        room.name = resolveRoomDisplayName(room, selfUserId, joined.summary?.['m.heroes']);
      }

      // Ephemeral events: typing & read receipts
      const selfReceiptReceived =
        ephemeralEvents.length > 0 ? applyEphemeralEvents(room, joined, selfUserId) : false;

      // Unread notifications (combine server counters with reliable client-side incoming message tracking)
      const serverNotifCount =
        typeof joined.unread_notifications?.notification_count === 'number'
          ? joined.unread_notifications.notification_count
          : undefined;
      const serverHighlightCount =
        typeof joined.unread_notifications?.highlight_count === 'number'
          ? joined.unread_notifications.highlight_count
          : undefined;

      const isActivelyReading =
        !options?.isInitialSync &&
        options?.activeRoomId === roomId &&
        options?.isWindowVisible !== false;

      if (isActivelyReading) {
        room.unreadCount = 0;
        room.highlightCount = 0;
      } else if (options?.isInitialSync) {
        if (serverNotifCount !== undefined) {
          room.unreadCount = serverNotifCount;
        }
        if (serverHighlightCount !== undefined) {
          room.highlightCount = serverHighlightCount;
        }
      } else if (selfReceiptReceived || hasNewSelfMessage) {
        room.unreadCount = serverNotifCount ?? 0;
        room.highlightCount = serverHighlightCount ?? 0;
      } else if (newIncomingFromOthers > 0) {
        room.unreadCount = Math.max(
          serverNotifCount ?? 0,
          (existing?.unreadCount || 0) + newIncomingFromOthers,
        );
        if (serverHighlightCount !== undefined) {
          room.highlightCount = Math.max(existing?.highlightCount || 0, serverHighlightCount);
        }
      } else {
        if (serverNotifCount !== undefined) {
          room.unreadCount = Math.max(existing?.unreadCount || 0, serverNotifCount);
        }
        if (serverHighlightCount !== undefined) {
          room.highlightCount = Math.max(existing?.highlightCount || 0, serverHighlightCount);
        }
      }

      const lastMsg = room.messages[room.messages.length - 1];
      if (lastMsg) {
        room.lastActivityTs = Math.max(room.lastActivityTs, lastMsg.timestamp);
      }

      // Skip replacing room reference if nothing materially changed
      const roomUnchanged =
        Boolean(existing) &&
        room.membership === existing.membership &&
        room.isDirect === existing.isDirect &&
        room.isPersonalNotes === existing.isPersonalNotes &&
        room.isTimelineComplete === existing.isTimelineComplete &&
        room.name === existing.name &&
        room.topic === existing.topic &&
        room.avatarMxcUrl === existing.avatarMxcUrl &&
        room.canonicalAlias === existing.canonicalAlias &&
        room.joinRule === existing.joinRule &&
        room.memberCount === existing.memberCount &&
        room.members === existing.members &&
        room.encryption === existing.encryption &&
        room.messages === existing.messages &&
        room.typingUserIds === existing.typingUserIds &&
        room.readReceipts === existing.readReceipts &&
        room.unreadCount === existing.unreadCount &&
        room.highlightCount === existing.highlightCount &&
        room.prevBatch === existing.prevBatch &&
        room.lastActivityTs === existing.lastActivityTs;

      if (!roomUnchanged) {
        ensureClonedRooms()[roomId] = room;
      }
    }
  }

  // Update direct flags across all rooms only when an account_data m.direct change occurred or a flag differs
  for (const roomId of Object.keys(nextRooms)) {
    const isDirect = directRoomIds.has(roomId);
    if (nextRooms[roomId].isDirect !== isDirect) {
      ensureClonedRooms()[roomId] = { ...nextRooms[roomId], isDirect };
    }
  }

  return nextRooms;
}

function applyEphemeralEvents(
  room: ChatRoom,
  joined: MatrixSyncJoinedRoom,
  selfUserId: string,
): boolean {
  let selfReceiptReceived = false;

  for (const ep of joined.ephemeral?.events || []) {
    if (ep.type === 'm.typing') {
      const userIds = Array.isArray(ep.content?.user_ids)
        ? (ep.content.user_ids as unknown[]).filter(
            (id): id is string => typeof id === 'string' && id !== selfUserId,
          )
        : [];
      const sameTyping =
        userIds.length === room.typingUserIds.length &&
        userIds.every((id, idx) => room.typingUserIds[idx] === id);
      if (!sameTyping) {
        room.typingUserIds = userIds;
      }
    } else if (ep.type === 'm.receipt' && ep.content) {
      for (const [eventId, receiptTypes] of Object.entries(ep.content)) {
        const typesObj = receiptTypes as Record<string, unknown> | undefined;
        const privateReadMap = typesObj?.['m.read.private'] as
          | Record<string, { ts?: number }>
          | undefined;
        if (privateReadMap && privateReadMap[selfUserId]) {
          selfReceiptReceived = true;
        }

        const readMap = typesObj?.['m.read'] as Record<string, { ts?: number }> | undefined;
        if (!readMap) continue;

        for (const [readerId, meta] of Object.entries(readMap)) {
          if (readerId === selfUserId) {
            selfReceiptReceived = true;
            continue;
          }
          // Remove reader from previous events so each user appears at their latest read marker
          for (const existingEventId of Object.keys(room.readReceipts)) {
            const filtered = room.readReceipts[existingEventId].filter(
              (entry) => entry.userId !== readerId,
            );
            if (filtered.length === 0) {
              delete room.readReceipts[existingEventId];
            } else {
              room.readReceipts[existingEventId] = filtered;
            }
          }
          const targetMsg = room.messages.find((m) => m.id === eventId);
          if (targetMsg && targetMsg.senderId === readerId) {
            continue;
          }
          const current = room.readReceipts[eventId] || [];
          room.readReceipts[eventId] = [
            ...current,
            { userId: readerId, ts: meta?.ts || Date.now() },
          ];
        }
      }
    }
  }

  return selfReceiptReceived;
}

export interface SyncLoopCallbacks {
  onStatusChange: (status: SyncStatus, errorMessage?: string) => void;
  onSyncData: (response: MatrixSyncResponse, isInitialSync: boolean) => Promise<void> | void;
  onAuthExpired: () => void;
}

export class MatrixSyncLoop {
  private session: MatrixSession;
  private callbacks: SyncLoopCallbacks;
  private since?: string;
  private running = false;
  private abortController: AbortController | null = null;
  private backoffMs = 1500;
  private retryTimer: number | null = null;

  constructor(session: MatrixSession, callbacks: SyncLoopCallbacks, initialSince?: string) {
    this.session = session;
    this.callbacks = callbacks;
    this.since = initialSince;
  }

  getSince(): string | undefined {
    return this.since;
  }

  setSince(nextSince?: string): void {
    this.since = nextSince;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.callbacks.onStatusChange('connecting');
    void this.pollLoop();
  }

  stop(): void {
    this.running = false;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.abortController?.abort();
    this.abortController = null;
  }

  reconnectNow(): void {
    if (!this.running) {
      this.start();
      return;
    }
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.abortController?.abort();
    this.backoffMs = 1500;
    this.callbacks.onStatusChange('connecting');
    void this.pollLoop();
  }

  private async pollLoop(): Promise<void> {
    while (this.running) {
      this.abortController = new AbortController();
      try {
        const isInitialSync = !this.since;
        const res = await syncOnce(this.session, this.since, 25000, this.abortController.signal);
        if (!this.running) return;
        this.since = res.next_batch;
        this.backoffMs = 1500;
        await this.callbacks.onSyncData(res, isInitialSync);
        if (!this.running) return;
        this.callbacks.onStatusChange('connected');
      } catch (err) {
        if (!this.running) return;
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof MatrixApiError && (err.status === 401 || err.errcode === 'M_UNKNOWN_TOKEN')) {
          this.stop();
          this.callbacks.onAuthExpired();
          return;
        }
        // If a cached `since` token is rejected by the homeserver, reset to a fresh initial sync
        if (this.since && err instanceof MatrixApiError && err.status === 400) {
          this.since = undefined;
          continue;
        }

        const msg = err instanceof Error ? err.message : 'Sync connection failed';
        this.callbacks.onStatusChange(this.since ? 'reconnecting' : 'error', msg);

        const waitMs =
          err instanceof MatrixApiError && err.retryAfterMs
            ? Math.max(err.retryAfterMs, 1500)
            : this.backoffMs;
        this.backoffMs = Math.min(this.backoffMs * 2, 15000);

        await new Promise<void>((resolve) => {
          this.retryTimer = window.setTimeout(() => {
            this.retryTimer = null;
            resolve();
          }, waitMs);
        });
      }
    }
  }
}
