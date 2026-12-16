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

export interface MessageReactionGroup {
  key: string;
  users: string[];
  /** userId -> reaction event_id (used to redact own reaction when toggling off) */
  eventIds: Record<string, string>;
}

export type CustomEmoteUsage = 'sticker' | 'emoticon';

export interface CustomEmoteItem {
  shortcode: string;
  url: string;
  body?: string;
  usage: CustomEmoteUsage[];
  info?: MatrixMediaInfo;
  addedAt?: number;
}

export interface OnlineStickerItem {
  id: string;
  title: string;
  category: string;
  previewUrl: string;
  sourceUrl: string;
  source: 'chinesebqb' | 'klipy' | 'giphy';
  width?: number;
  height?: number;
  mimeType?: string;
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
  customEmotes?: Record<string, string>;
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
  isEdited?: boolean;
  editedAt?: number;
  reactions?: Record<string, MessageReactionGroup>;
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

export interface CryptoDeviceSummary {
  deviceId: string;
  displayName?: string;
  lastSeenIp?: string;
  lastSeenTs?: number;
  ed25519Key?: string;
  isCurrent: boolean;
  isVerified: boolean;
  isLocallyTrusted: boolean;
  isCrossSigningTrusted: boolean;
  isBlacklisted: boolean;
}

export interface KeyBackupInfo {
  hasServerBackup: boolean;
  version?: string;
  count?: number;
  algorithm?: string;
  localBackupEnabled: boolean;
}

export interface SasVerificationState {
  flowId: string;
  userId: string;
  otherDeviceId?: string;
  phase: 'requested' | 'ready' | 'showing-sas' | 'waiting-other' | 'done' | 'cancelled';
  isIncoming: boolean;
  emojis?: Array<{ symbol: string; description: string }>;
  decimals?: number[];
  cancelReason?: string;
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
  isPersonalNotes?: boolean;
  isTimelineComplete?: boolean;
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
