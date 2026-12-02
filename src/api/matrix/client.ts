import type {
  LoginResponse,
  MatrixErrorResponse,
  MatrixMessageContent,
  MatrixMessagesResponse,
  MatrixSession,
  MatrixSyncResponse,
  WhoAmIResponse,
} from '../../types';

export class MatrixApiError extends Error {
  readonly status: number;
  readonly errcode?: string;
  readonly retryAfterMs?: number;

  constructor(message: string, status: number, errcode?: string, retryAfterMs?: number) {
    super(message);
    this.name = 'MatrixApiError';
    this.status = status;
    this.errcode = errcode;
    this.retryAfterMs = retryAfterMs;
  }
}

interface MatrixRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  accessToken?: string;
  body?: unknown;
  signal?: AbortSignal;
}

export async function matrixRequest<T>(
  baseUrl: string,
  path: string,
  options: MatrixRequestOptions = {},
): Promise<T> {
  const { method = 'GET', accessToken, body, signal } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  if (!response.ok) {
    let errData: MatrixErrorResponse | null = null;
    try {
      errData = (await response.json()) as MatrixErrorResponse;
    } catch {
      // Non-JSON response
    }
    throw new MatrixApiError(
      errData?.error || `Matrix API error (HTTP ${response.status})`,
      response.status,
      errData?.errcode,
      errData?.retry_after_ms,
    );
  }

  if (response.status === 204) {
    return {} as T;
  }

  return (await response.json()) as T;
}

export async function loginWithPassword(
  baseUrl: string,
  username: string,
  password: string,
): Promise<LoginResponse> {
  return matrixRequest<LoginResponse>(baseUrl, '/_matrix/client/v3/login', {
    method: 'POST',
    body: {
      type: 'm.login.password',
      identifier: {
        type: 'm.id.user',
        user: username.trim(),
      },
      password,
      initial_device_display_name: 'Continuwuity Web',
    },
  });
}

export async function fetchWhoAmI(baseUrl: string, accessToken: string): Promise<WhoAmIResponse> {
  return matrixRequest<WhoAmIResponse>(baseUrl, '/_matrix/client/v3/account/whoami', {
    method: 'GET',
    accessToken,
  });
}

export async function logoutSession(session: MatrixSession): Promise<void> {
  try {
    await matrixRequest(session.homeserverUrl, '/_matrix/client/v3/logout', {
      method: 'POST',
      accessToken: session.accessToken,
      body: {},
    });
  } catch {
    // Always clear client session even if server logout fails
  }
}

export async function fetchUserProfile(
  session: MatrixSession,
  userId: string,
): Promise<{ displayname?: string; avatar_url?: string }> {
  return matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/profile/${encodeURIComponent(userId)}`,
    {
      method: 'GET',
      accessToken: session.accessToken,
    },
  );
}

export async function syncOnce(
  session: MatrixSession,
  since?: string,
  timeoutMs = 30000,
  signal?: AbortSignal,
): Promise<MatrixSyncResponse> {
  const params = new URLSearchParams();
  if (since) {
    params.set('since', since);
    params.set('timeout', String(timeoutMs));
  } else {
    params.set('timeout', '0');
    params.set(
      'filter',
      JSON.stringify({
        room: {
          state: { lazy_load_members: true },
          timeline: { limit: 40 },
        },
      }),
    );
  }
  return matrixRequest<MatrixSyncResponse>(
    session.homeserverUrl,
    `/_matrix/client/v3/sync?${params.toString()}`,
    {
      method: 'GET',
      accessToken: session.accessToken,
      signal,
    },
  );
}

export async function sendRoomMessage(
  session: MatrixSession,
  roomId: string,
  txnId: string,
  content: MatrixMessageContent,
): Promise<{ event_id: string }> {
  return matrixRequest<{ event_id: string }>(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${encodeURIComponent(txnId)}`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: content,
    },
  );
}

export async function sendTypingNotification(
  session: MatrixSession,
  roomId: string,
  typing: boolean,
  timeoutMs = 20000,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/typing/${encodeURIComponent(session.userId)}`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: typing ? { typing: true, timeout: timeoutMs } : { typing: false },
    },
  );
}

export async function sendReadReceipt(
  session: MatrixSession,
  roomId: string,
  eventId: string,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/receipt/m.read/${encodeURIComponent(eventId)}`,
    {
      method: 'POST',
      accessToken: session.accessToken,
      body: {},
    },
  );
}

export async function fetchRoomHistory(
  session: MatrixSession,
  roomId: string,
  fromToken: string,
  limit = 35,
): Promise<MatrixMessagesResponse> {
  const params = new URLSearchParams({
    from: fromToken,
    dir: 'b',
    limit: String(limit),
  });
  return matrixRequest<MatrixMessagesResponse>(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`,
    {
      method: 'GET',
      accessToken: session.accessToken,
    },
  );
}

export async function joinRoom(
  session: MatrixSession,
  roomIdOrAlias: string,
): Promise<{ room_id: string }> {
  return matrixRequest<{ room_id: string }>(
    session.homeserverUrl,
    `/_matrix/client/v3/join/${encodeURIComponent(roomIdOrAlias.trim())}`,
    {
      method: 'POST',
      accessToken: session.accessToken,
      body: {},
    },
  );
}

export async function leaveRoom(session: MatrixSession, roomId: string): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/leave`,
    {
      method: 'POST',
      accessToken: session.accessToken,
      body: {},
    },
  );
}

export async function createRoom(
  session: MatrixSession,
  payload: { name: string; topic?: string; isPrivate: boolean },
): Promise<{ room_id: string }> {
  return matrixRequest<{ room_id: string }>(session.homeserverUrl, '/_matrix/client/v3/createRoom', {
    method: 'POST',
    accessToken: session.accessToken,
    body: {
      name: payload.name.trim(),
      topic: payload.topic?.trim() || undefined,
      preset: payload.isPrivate ? 'private_chat' : 'public_chat',
      visibility: payload.isPrivate ? 'private' : 'public',
    },
  });
}
