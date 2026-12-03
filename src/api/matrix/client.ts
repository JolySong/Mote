import type {
  LoginResponse,
  MatrixErrorResponse,
  MatrixMessageContent,
  MatrixMessagesResponse,
  MatrixSession,
  MatrixSyncResponse,
  RegistrationProbeResult,
  UiaaResponse,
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

/**
 * Sends a Matrix HTTP request with an already JSON-serialized body string
 * (such as payloads produced by @matrix-org/matrix-sdk-crypto-wasm) and
 * returns the raw JSON response text for OlmMachine.markRequestAsSent().
 */
export async function rawMatrixRequest(
  session: MatrixSession,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  rawJsonBody?: string,
  signal?: AbortSignal,
): Promise<string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${session.accessToken}`,
  };
  if (rawJsonBody !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${session.homeserverUrl.replace(/\/+$/, '')}${path}`, {
    method,
    headers,
    body: rawJsonBody,
    signal,
  });

  const text = await response.text();
  if (!response.ok) {
    let errData: MatrixErrorResponse | null = null;
    try {
      errData = JSON.parse(text) as MatrixErrorResponse;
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

  return text || '{}';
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

async function rawRegisterRequest(
  baseUrl: string,
  payload: Record<string, unknown>,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, '')}/_matrix/client/v3/register?kind=user`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  return { status: response.status, data };
}

export async function probeRegistrationFlows(baseUrl: string): Promise<RegistrationProbeResult> {
  const { status, data } = await rawRegisterRequest(baseUrl, {});

  if (status === 401) {
    const uiaa = data as unknown as UiaaResponse;
    const stages = (uiaa.flows || []).map((f) => f.stages || []);
    const supportsDummy = stages.some(
      (flow) => flow.length === 0 || (flow.length === 1 && flow[0] === 'm.login.dummy'),
    );
    const supportsToken = stages.some((flow) =>
      flow.includes('m.login.registration_token'),
    );
    const requiresToken = supportsToken && !supportsDummy;

    return {
      enabled: stages.length > 0,
      requiresToken,
      supportsToken,
      supportsDummy,
      stages,
    };
  }

  if (status === 403) {
    return {
      enabled: false,
      requiresToken: false,
      supportsToken: false,
      supportsDummy: false,
      stages: [],
      reason: typeof data.error === 'string' ? data.error : undefined,
    };
  }

  if (status >= 200 && status < 300) {
    return {
      enabled: true,
      requiresToken: false,
      supportsToken: false,
      supportsDummy: true,
      stages: [['m.login.dummy']],
    };
  }

  throw new MatrixApiError(
    typeof data.error === 'string' ? data.error : `Registration probe failed (HTTP ${status})`,
    status,
    typeof data.errcode === 'string' ? data.errcode : undefined,
  );
}

export async function registerUser(
  baseUrl: string,
  params: {
    username: string;
    password: string;
    registrationToken?: string;
  },
): Promise<LoginResponse> {
  const baseBody: Record<string, unknown> = {
    username: params.username.trim(),
    password: params.password,
    initial_device_display_name: 'Continuwuity Web',
    inhibit_login: false,
  };

  const first = await rawRegisterRequest(baseUrl, baseBody);
  if (first.status >= 200 && first.status < 300) {
    return first.data as unknown as LoginResponse;
  }

  if (first.status !== 401) {
    throw new MatrixApiError(
      typeof first.data.error === 'string'
        ? first.data.error
        : `Registration failed (HTTP ${first.status})`,
      first.status,
      typeof first.data.errcode === 'string' ? first.data.errcode : undefined,
    );
  }

  const uiaa = first.data as unknown as UiaaResponse;
  const flows = uiaa.flows || [];
  const session = uiaa.session;

  const hasTokenFlow = flows.some((f) =>
    f.stages.every(
      (s) => s === 'm.login.registration_token' || s === 'm.login.dummy',
    ) && f.stages.includes('m.login.registration_token'),
  );
  const hasDummyOnlyFlow = flows.some(
    (f) => f.stages.length === 0 || (f.stages.length === 1 && f.stages[0] === 'm.login.dummy'),
  );

  // Prefer registration_token flow when user provided a token or when server requires one
  if (params.registrationToken && hasTokenFlow) {
    const tokenRes = await rawRegisterRequest(baseUrl, {
      ...baseBody,
      auth: {
        type: 'm.login.registration_token',
        token: params.registrationToken,
        session,
      },
    });

    if (tokenRes.status >= 200 && tokenRes.status < 300) {
      return tokenRes.data as unknown as LoginResponse;
    }

    if (tokenRes.status === 401) {
      const nextUiaa = tokenRes.data as unknown as UiaaResponse;
      if (nextUiaa.errcode || nextUiaa.error) {
        throw new MatrixApiError(
          nextUiaa.error || 'Invalid registration token',
          401,
          nextUiaa.errcode,
        );
      }
      // Some servers chain m.login.dummy after m.login.registration_token
      const dummyAfterToken = await rawRegisterRequest(baseUrl, {
        ...baseBody,
        auth: {
          type: 'm.login.dummy',
          session: nextUiaa.session || session,
        },
      });
      if (dummyAfterToken.status >= 200 && dummyAfterToken.status < 300) {
        return dummyAfterToken.data as unknown as LoginResponse;
      }
      throw new MatrixApiError(
        typeof dummyAfterToken.data.error === 'string'
          ? dummyAfterToken.data.error
          : `Registration failed (HTTP ${dummyAfterToken.status})`,
        dummyAfterToken.status,
        typeof dummyAfterToken.data.errcode === 'string'
          ? dummyAfterToken.data.errcode
          : undefined,
      );
    }

    throw new MatrixApiError(
      typeof tokenRes.data.error === 'string'
        ? tokenRes.data.error
        : `Registration failed (HTTP ${tokenRes.status})`,
      tokenRes.status,
      typeof tokenRes.data.errcode === 'string' ? tokenRes.data.errcode : undefined,
    );
  }

  if (hasDummyOnlyFlow) {
    const dummyRes = await rawRegisterRequest(baseUrl, {
      ...baseBody,
      auth: {
        type: 'm.login.dummy',
        session,
      },
    });
    if (dummyRes.status >= 200 && dummyRes.status < 300) {
      return dummyRes.data as unknown as LoginResponse;
    }
    throw new MatrixApiError(
      typeof dummyRes.data.error === 'string'
        ? dummyRes.data.error
        : `Registration failed (HTTP ${dummyRes.status})`,
      dummyRes.status,
      typeof dummyRes.data.errcode === 'string' ? dummyRes.data.errcode : undefined,
    );
  }

  if (hasTokenFlow && !params.registrationToken) {
    throw new MatrixApiError(
      'Registration token required',
      401,
      'REGISTRATION_TOKEN_REQUIRED',
    );
  }

  const stageSummary = flows.map((f) => f.stages.join(' + ')).join(' / ') || 'unknown';
  throw new MatrixApiError(stageSummary, 401, 'UNSUPPORTED_UIAA_FLOW');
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

export async function sendRoomEvent(
  session: MatrixSession,
  roomId: string,
  eventType: string,
  txnId: string,
  content: Record<string, unknown>,
): Promise<{ event_id: string }> {
  return matrixRequest<{ event_id: string }>(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/${encodeURIComponent(eventType)}/${encodeURIComponent(txnId)}`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: content,
    },
  );
}

export async function sendRoomMessage(
  session: MatrixSession,
  roomId: string,
  txnId: string,
  content: MatrixMessageContent,
): Promise<{ event_id: string }> {
  return sendRoomEvent(
    session,
    roomId,
    'm.room.message',
    txnId,
    content as unknown as Record<string, unknown>,
  );
}

export async function fetchJoinedMembers(
  session: MatrixSession,
  roomId: string,
): Promise<Record<string, { display_name?: string | null; avatar_url?: string | null }>> {
  const res = await matrixRequest<{
    joined?: Record<string, { display_name?: string | null; avatar_url?: string | null }>;
  }>(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/joined_members`,
    {
      method: 'GET',
      accessToken: session.accessToken,
    },
  );
  return res.joined || {};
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
  payload: { name: string; topic?: string; isPrivate: boolean; enableEncryption?: boolean },
): Promise<{ room_id: string }> {
  const initialState = payload.enableEncryption
    ? [
        {
          type: 'm.room.encryption',
          state_key: '',
          content: {
            algorithm: 'm.megolm.v1.aes-sha2',
          },
        },
      ]
    : undefined;

  return matrixRequest<{ room_id: string }>(session.homeserverUrl, '/_matrix/client/v3/createRoom', {
    method: 'POST',
    accessToken: session.accessToken,
    body: {
      name: payload.name.trim(),
      topic: payload.topic?.trim() || undefined,
      preset: payload.isPrivate ? 'private_chat' : 'public_chat',
      visibility: payload.isPrivate ? 'private' : 'public',
      initial_state: initialState,
    },
  });
}

export async function updateUserDisplayName(
  session: MatrixSession,
  displayName: string,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/profile/${encodeURIComponent(session.userId)}/displayname`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: { displayname: displayName.trim() },
    },
  );
}

export async function updateUserAvatarUrl(
  session: MatrixSession,
  avatarMxcUrl: string | null,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/profile/${encodeURIComponent(session.userId)}/avatar_url`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: avatarMxcUrl ? { avatar_url: avatarMxcUrl } : {},
    },
  );
}

export async function setRoomStateEvent(
  session: MatrixSession,
  roomId: string,
  eventType: string,
  content: Record<string, unknown>,
  stateKey = '',
): Promise<{ event_id: string }> {
  const path = `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/${encodeURIComponent(eventType)}/${encodeURIComponent(stateKey)}`;
  return matrixRequest<{ event_id: string }>(session.homeserverUrl, path, {
    method: 'PUT',
    accessToken: session.accessToken,
    body: content,
  });
}

export async function inviteUserToRoomApi(
  session: MatrixSession,
  roomId: string,
  userId: string,
  reason?: string,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/invite`,
    {
      method: 'POST',
      accessToken: session.accessToken,
      body: {
        user_id: userId.trim(),
        reason: reason?.trim() || undefined,
      },
    },
  );
}

export async function searchUserDirectoryApi(
  session: MatrixSession,
  searchTerm: string,
  limit = 10,
): Promise<{
  results: Array<{ user_id: string; display_name?: string; avatar_url?: string }>;
  limited?: boolean;
}> {
  return matrixRequest(
    session.homeserverUrl,
    '/_matrix/client/v3/user_directory/search',
    {
      method: 'POST',
      accessToken: session.accessToken,
      body: {
        search_term: searchTerm.trim(),
        limit,
      },
    },
  );
}

export const PERSONAL_NOTES_ACCOUNT_DATA_TYPE = 'im.continuwuity.personal_notes';

export async function getUserAccountData<T = Record<string, unknown>>(
  session: MatrixSession,
  eventType: string,
): Promise<T | null> {
  try {
    return await matrixRequest<T>(
      session.homeserverUrl,
      `/_matrix/client/v3/user/${encodeURIComponent(session.userId)}/account_data/${encodeURIComponent(eventType)}`,
      {
        method: 'GET',
        accessToken: session.accessToken,
      },
    );
  } catch (err) {
    if (err instanceof MatrixApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function putUserAccountData(
  session: MatrixSession,
  eventType: string,
  content: Record<string, unknown>,
): Promise<void> {
  await matrixRequest(
    session.homeserverUrl,
    `/_matrix/client/v3/user/${encodeURIComponent(session.userId)}/account_data/${encodeURIComponent(eventType)}`,
    {
      method: 'PUT',
      accessToken: session.accessToken,
      body: content,
    },
  );
}

export function formatKeyFingerprint(base64Key?: string): string {
  if (!base64Key) return '';
  return base64Key.replace(/(.{4})/g, '$1 ').trim();
}

