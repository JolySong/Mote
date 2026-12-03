import type {
  MatrixEncryptedFile,
  MatrixMediaInfo,
  MatrixMsgType,
  MatrixTimelineEvent,
} from './matrix';

export interface MatrixSession {
  homeserverUrl: string;
  serverDisplayName: string;
  userId: string;
  accessToken: string;
  deviceId: string;
  displayName?: string;
  avatarMxcUrl?: string;
  supportsAuthenticatedMedia: boolean;
}

export interface DiscoveredServerInfo {
  input: string;
  baseUrl: string;
  viaWellKnown: boolean;
  versions: string[];
  loginFlows: string[];
  supportsAuthenticatedMedia: boolean;
}

export type MessageDeliveryStatus = 'sending' | 'uploading' | 'sent' | 'failed';

export interface MessageReplyPreview {
  eventId: string;
  senderId: string;
  senderName: string;
  body: string;
  msgtype?: string;
}

export interface MessageMentionTarget {
  userId: string;
  displayName: string;
}

export interface MessageMentions {
  userIds?: string[];
  room?: boolean;
  targets?: MessageMentionTarget[];
}

export interface ChatMessage {
  id: string; // event_id once confirmed, or local txnId while optimistic
  txnId?: string;
  roomId: string;
  senderId: string;
  timestamp: number;
  type: 'message' | 'encrypted' | 'notice' | 'redacted';
  msgtype: MatrixMsgType | string;
  body: string;
  filename?: string;
  mxcUrl?: string;
  encryptedFile?: MatrixEncryptedFile;
  localPreviewUrl?: string; // ObjectURL used during optimistic upload before server mxc:// settles
  mediaInfo?: MatrixMediaInfo;
  isEncryptedOrigin?: boolean;
  rawEncryptedEvent?: MatrixTimelineEvent;
  decryptionError?: string;
  encryptionAlgorithm?: string;
  encryptionSessionId?: string;
  encryptionDeviceId?: string;
  replyToEventId?: string;
  mentions?: MessageMentions;
  status: MessageDeliveryStatus;
  uploadProgress?: number; // 0..100
  errorMessage?: string;
  retryPayload?: {
    body: string;
    file?: File;
    replyToEventId?: string;
    mentions?: MessageMentions;
  };
}

export interface RoomMember {
  userId: string;
  displayName: string;
  avatarMxcUrl?: string;
  membership: 'join' | 'invite' | 'leave' | 'ban';
}

export interface RoomEncryptionState {
  isEncrypted: boolean;
  algorithm?: string;
  rotationPeriodMs?: number;
  deviceKeyStatus: 'ready' | 'initializing' | 'error' | 'not-encrypted';
}

export interface CryptoEngineStatus {
  state: 'idle' | 'initializing' | 'ready' | 'error';
  ed25519Key?: string;
  curve25519Key?: string;
  errorMessage?: string;
}

export type RoomJoinRule = 'public' | 'invite' | 'knock' | 'restricted' | 'private';

export interface DirectoryUser {
  userId: string;
  displayName?: string;
  avatarMxcUrl?: string;
}

export interface ReadReceiptEntry {
  userId: string;
  ts: number;
}

export interface ChatRoom {
  roomId: string;
  name: string;
  canonicalAlias?: string;
  topic?: string;
  avatarMxcUrl?: string;
  joinRule?: RoomJoinRule;
  isDirect: boolean;
  membership: 'join' | 'invite';
  inviterId?: string;
  memberCount: number;
  members: Record<string, RoomMember>;
  encryption: RoomEncryptionState;
  messages: ChatMessage[];
  typingUserIds: string[];
  /** Map of eventId -> list of userIds who read up to this event */
  readReceipts: Record<string, ReadReceiptEntry[]>;
  unreadCount: number;
  highlightCount: number;
  prevBatch?: string;
  hasMoreHistory: boolean;
  isLoadingHistory: boolean;
  lastActivityTs: number;
}

export type SyncStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface PendingAttachment {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'audio' | 'file';
  previewUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
}
