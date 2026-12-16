/**
 * Raw Matrix Client-Server API types compatible with Continuwuity homeservers.
 */

export interface WellKnownClientResponse {
  'm.homeserver'?: {
    base_url?: string;
  };
  'm.identity_server'?: {
    base_url?: string;
  };
}

export interface ServerVersionsResponse {
  versions: string[];
  unstable_features?: Record<string, boolean>;
}

export interface LoginFlow {
  type: string;
}

export interface LoginFlowsResponse {
  flows: LoginFlow[];
}

export interface LoginResponse {
  user_id: string;
  access_token: string;
  device_id?: string;
  home_server?: string;
  well_known?: WellKnownClientResponse;
}

export interface UiaaFlow {
  stages: string[];
}

export interface UiaaResponse {
  session?: string;
  flows?: UiaaFlow[];
  completed?: string[];
  params?: Record<string, unknown>;
  errcode?: string;
  error?: string;
}

export interface RegistrationProbeResult {
  enabled: boolean;
  requiresToken: boolean;
  supportsToken: boolean;
  supportsDummy: boolean;
  stages: string[][];
  reason?: string;
}

export interface WhoAmIResponse {
  user_id: string;
  device_id?: string;
  is_guest?: boolean;
}

export interface MatrixMediaInfo {
  mimetype?: string;
  size?: number;
  w?: number;
  h?: number;
  duration?: number;
  thumbnail_url?: string;
  thumbnail_file?: MatrixEncryptedFile;
  thumbnail_info?: {
    mimetype?: string;
    size?: number;
    w?: number;
    h?: number;
  };
}

export type MatrixMsgType =
  | 'm.text'
  | 'm.notice'
  | 'm.emote'
  | 'm.image'
  | 'm.video'
  | 'm.audio'
  | 'm.file'
  | 'm.sticker';

export interface MatrixRelatesTo {
  'm.in_reply_to'?: {
    event_id: string;
  };
  rel_type?: string;
  event_id?: string;
  key?: string;
}

export interface MatrixMentions {
  user_ids?: string[];
  room?: boolean;
}

export interface MatrixEncryptedFile {
  url: string;
  key: Record<string, unknown>;
  iv: string;
  hashes: Record<string, string>;
  v: string;
}

export interface MatrixMessageContent {
  msgtype: MatrixMsgType | string;
  body: string;
  filename?: string;
  format?: string;
  formatted_body?: string;
  url?: string;
  file?: MatrixEncryptedFile;
  info?: MatrixMediaInfo;
  'm.relates_to'?: MatrixRelatesTo;
  'm.mentions'?: MatrixMentions;
  'm.new_content'?: Partial<MatrixMessageContent>;
}

export interface MatrixDeviceInfo {
  device_id: string;
  display_name?: string;
  last_seen_ip?: string;
  last_seen_ts?: number;
}

export interface MatrixKeyBackupVersion {
  algorithm: string;
  auth_data: {
    public_key?: string;
    signatures?: Record<string, Record<string, string>>;
  };
  count: number;
  etag: string;
  version: string;
}

export interface MatrixEncryptedContent {
  algorithm?: string;
  sender_key?: string;
  ciphertext?: string | Record<string, unknown>;
  session_id?: string;
  device_id?: string;
}

export interface MatrixStateEvent {
  type: string;
  state_key?: string;
  sender: string;
  event_id?: string;
  origin_server_ts?: number;
  content: Record<string, unknown>;
}

export interface MatrixTimelineEvent {
  type: string;
  event_id: string;
  sender: string;
  origin_server_ts: number;
  state_key?: string;
  content: Record<string, unknown>;
  unsigned?: {
    transaction_id?: string;
    age?: number;
    redacted_because?: unknown;
  };
}

export interface MatrixSyncJoinedRoom {
  summary?: {
    'm.heroes'?: string[];
    'm.joined_member_count'?: number;
    'm.invited_member_count'?: number;
  };
  state?: {
    events?: MatrixStateEvent[];
  };
  timeline?: {
    events?: MatrixTimelineEvent[];
    limited?: boolean;
    prev_batch?: string;
  };
  ephemeral?: {
    events?: Array<{
      type: string;
      content: Record<string, unknown>;
    }>;
  };
  unread_notifications?: {
    highlight_count?: number;
    notification_count?: number;
  };
}

export interface MatrixSyncInvitedRoom {
  invite_state?: {
    events?: MatrixStateEvent[];
  };
}

export interface MatrixSyncResponse {
  next_batch: string;
  rooms?: {
    join?: Record<string, MatrixSyncJoinedRoom>;
    invite?: Record<string, MatrixSyncInvitedRoom>;
    leave?: Record<string, unknown>;
  };
  account_data?: {
    events?: Array<{
      type: string;
      content: Record<string, unknown>;
    }>;
  };
  to_device?: {
    events?: Array<Record<string, unknown>>;
  };
  device_lists?: {
    changed?: string[];
    left?: string[];
  };
  device_one_time_keys_count?: Record<string, number>;
  device_unused_fallback_key_types?: string[];
}

export interface MatrixMessagesResponse {
  start: string;
  end?: string;
  chunk: MatrixTimelineEvent[];
}

export interface MatrixErrorResponse {
  errcode?: string;
  error?: string;
  retry_after_ms?: number;
}
