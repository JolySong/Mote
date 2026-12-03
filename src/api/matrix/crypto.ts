import {
  Attachment,
  CollectStrategy,
  DecryptionSettings,
  DeviceId,
  DeviceLists,
  EncryptedAttachment,
  EncryptionSettings,
  KeysBackupRequest,
  KeysClaimRequest,
  KeysQueryRequest,
  KeysUploadRequest,
  OlmMachine,
  RequestType,
  RoomId,
  RoomKeyInfo,
  RoomMessageRequest,
  SignatureUploadRequest,
  ToDeviceRequest,
  TrustRequirement,
  UserId,
  initAsync,
} from '@matrix-org/matrix-sdk-crypto-wasm';
import type {
  MatrixEncryptedFile,
  MatrixMessageContent,
  MatrixSession,
  MatrixSyncResponse,
  MatrixTimelineEvent,
} from '../../types';
import { rawMatrixRequest } from './client';

let wasmInitPromise: Promise<void> | null = null;

export async function ensureCryptoWasmInitialized(): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = initAsync().catch((err) => {
      wasmInitPromise = null;
      throw err;
    });
  }
  await wasmInitPromise;
}

/**
 * Builds a deterministic IndexedDB store name scoped to homeserver + user + device
 * so multiple accounts/devices never collide in browser storage.
 */
function buildCryptoStoreName(session: MatrixSession): string {
  const safeHost = session.homeserverUrl
    .replace(/^https?:\/\//, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 48);
  const safeUser = session.userId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const safeDevice = session.deviceId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48);
  return `cw_crypto_${safeHost}_${safeUser}_${safeDevice}`;
}

export function formatKeyFingerprint(base64Key?: string): string {
  if (!base64Key) return '';
  return base64Key.replace(/(.{4})/g, '$1 ').trim();
}

export type DecryptEventResult =
  | { ok: true; decryptedEvent: MatrixTimelineEvent }
  | { ok: false; error: string };

type OutgoingRequestItem =
  | KeysUploadRequest
  | KeysQueryRequest
  | KeysClaimRequest
  | ToDeviceRequest
  | SignatureUploadRequest
  | RoomMessageRequest
  | KeysBackupRequest;

export class MatrixCryptoManager {
  private readonly session: MatrixSession;
  private readonly machine: OlmMachine;
  private closed = false;
  private outgoingChain: Promise<void> = Promise.resolve();
  private claimChain: Promise<void> = Promise.resolve();
  private readonly roomLocks = new Map<string, Promise<void>>();

  readonly ed25519Key: string;
  readonly curve25519Key: string;

  private constructor(
    session: MatrixSession,
    machine: OlmMachine,
    ed25519Key: string,
    curve25519Key: string,
  ) {
    this.session = session;
    this.machine = machine;
    this.ed25519Key = ed25519Key;
    this.curve25519Key = curve25519Key;
  }

  static async create(
    session: MatrixSession,
    onRoomKeysUpdated?: (roomIds: string[]) => void,
  ): Promise<MatrixCryptoManager> {
    await ensureCryptoWasmInitialized();

    const storeName = buildCryptoStoreName(session);
    const machine = await OlmMachine.initialize(
      new UserId(session.userId),
      new DeviceId(session.deviceId),
      storeName,
    );

    const identity = machine.identityKeys;
    const ed25519Key = identity.ed25519.toBase64();
    const curve25519Key = identity.curve25519.toBase64();

    const manager = new MatrixCryptoManager(session, machine, ed25519Key, curve25519Key);

    // Enable automatic key requests for missing room keys if another own device is online
    machine.roomKeyRequestsEnabled = true;

    if (onRoomKeysUpdated) {
      machine.registerRoomKeyUpdatedCallback(async (infos: RoomKeyInfo[]) => {
        if (manager.closed) return;
        const roomIds = Array.from(
          new Set(
            infos
              .map((info) => {
                try {
                  return info.roomId.toString();
                } catch {
                  return '';
                }
              })
              .filter(Boolean),
          ),
        );
        if (roomIds.length > 0) {
          onRoomKeysUpdated(roomIds);
        }
      });
    }

    // Track our own user devices and immediately upload device + one-time keys
    await manager.updateTrackedUsers([session.userId]);
    await manager.flushOutgoingRequests();

    return manager;
  }

  isClosed(): boolean {
    return this.closed;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.machine.close();
    } catch {
      // Ignore shutdown errors if already closed
    }
  }

  private runWithRoomLock<T>(roomId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomId) || Promise.resolve();
    let release!: () => void;
    const nextGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = prev.then(() => nextGate);
    this.roomLocks.set(roomId, chain);

    return prev
      .then(() => task())
      .finally(() => {
        release();
        if (this.roomLocks.get(roomId) === chain) {
          this.roomLocks.delete(roomId);
        }
      });
  }

  /**
   * Feeds /sync to_device events, device_lists, and one-time key counts into OlmMachine.
   * Must run BEFORE decrypting timeline events from the same /sync payload so newly
   * delivered Megolm room keys are immediately available.
   */
  async receiveSyncChanges(sync: MatrixSyncResponse): Promise<void> {
    if (this.closed) return;

    const toDeviceJson = JSON.stringify(sync.to_device?.events || []);
    const changedUsers = (sync.device_lists?.changed || [])
      .filter((id) => typeof id === 'string' && id.startsWith('@'))
      .map((id) => new UserId(id));
    const leftUsers = (sync.device_lists?.left || [])
      .filter((id) => typeof id === 'string' && id.startsWith('@'))
      .map((id) => new UserId(id));
    const deviceLists = new DeviceLists(changedUsers, leftUsers);

    const otkCounts = new Map<string, number>();
    if (sync.device_one_time_keys_count) {
      for (const [algo, count] of Object.entries(sync.device_one_time_keys_count)) {
        if (typeof count === 'number') {
          otkCounts.set(algo, count);
        }
      }
    }

    const unusedFallbackKeys = Array.isArray(sync.device_unused_fallback_key_types)
      ? new Set<string>(sync.device_unused_fallback_key_types)
      : undefined;

    const decryptionSettings = new DecryptionSettings(TrustRequirement.Untrusted);

    await this.machine.receiveSyncChanges(
      toDeviceJson,
      deviceLists,
      otkCounts,
      unusedFallbackKeys,
      decryptionSettings,
    );

    if (this.closed) return;

    // Claim any missing Olm sessions needed to answer key requests, then flush outgoing requests
    await this.claimMissingSessions([]);
    await this.flushOutgoingRequests();
  }

  async updateTrackedUsers(userIds: string[]): Promise<void> {
    if (this.closed || userIds.length === 0) return;
    const validIds = Array.from(
      new Set(userIds.filter((id) => typeof id === 'string' && id.startsWith('@'))),
    );
    if (validIds.length === 0) return;

    // Fresh UserId instances are required because WASM consumes the array elements
    const wasmUserIds = validIds.map((id) => new UserId(id));
    await this.machine.updateTrackedUsers(wasmUserIds);
    await this.flushOutgoingRequests();
  }

  async flushOutgoingRequests(): Promise<void> {
    const run = async () => {
      if (this.closed) return;
      const requests = (await this.machine.outgoingRequests()) as OutgoingRequestItem[];
      for (const req of requests) {
        if (this.closed) return;
        await this.executeOutgoingRequest(req);
      }
    };

    this.outgoingChain = this.outgoingChain.then(run, run);
    await this.outgoingChain;
  }

  private async executeOutgoingRequest(req: OutgoingRequestItem): Promise<void> {
    try {
      switch (req.type) {
        case RequestType.KeysUpload: {
          const r = req as KeysUploadRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'POST',
            '/_matrix/client/v3/keys/upload',
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        case RequestType.KeysQuery: {
          const r = req as KeysQueryRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'POST',
            '/_matrix/client/v3/keys/query',
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        case RequestType.KeysClaim: {
          const r = req as KeysClaimRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'POST',
            '/_matrix/client/v3/keys/claim',
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        case RequestType.ToDevice: {
          const r = req as ToDeviceRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'PUT',
            `/_matrix/client/v3/sendToDevice/${encodeURIComponent(r.event_type)}/${encodeURIComponent(r.txn_id)}`,
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        case RequestType.SignatureUpload: {
          const r = req as SignatureUploadRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'POST',
            '/_matrix/client/v3/keys/signatures/upload',
            r.body,
          );
          if (r.id) {
            await this.machine.markRequestAsSent(r.id, r.type, responseText);
          }
          break;
        }
        case RequestType.RoomMessage: {
          const r = req as RoomMessageRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'PUT',
            `/_matrix/client/v3/rooms/${encodeURIComponent(r.room_id)}/send/${encodeURIComponent(r.event_type)}/${encodeURIComponent(r.txn_id)}`,
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        case RequestType.KeysBackup: {
          const r = req as KeysBackupRequest;
          const responseText = await rawMatrixRequest(
            this.session,
            'PUT',
            `/_matrix/client/v3/room_keys/keys?version=${encodeURIComponent(r.version)}`,
            r.body,
          );
          await this.machine.markRequestAsSent(r.id, r.type, responseText);
          break;
        }
        default:
          break;
      }
    } catch {
      // Transient failures will be retried on the next outgoingRequests() flush
    }
  }

  private async claimMissingSessions(userIds: string[]): Promise<void> {
    const run = async () => {
      if (this.closed) return;
      const wasmIds = userIds
        .filter((id) => typeof id === 'string' && id.startsWith('@'))
        .map((id) => new UserId(id));
      const claimReq = await this.machine.getMissingSessions(wasmIds);
      if (claimReq && !this.closed) {
        await this.executeOutgoingRequest(claimReq);
      }
    };

    this.claimChain = this.claimChain.then(run, run);
    await this.claimChain;
  }

  /**
   * Ensures device lists are synced, Olm sessions are claimed, Megolm room keys
   * are shared with every joined member device, and returns the encrypted
   * `m.room.encrypted` event content ready for PUT /send/m.room.encrypted/{txnId}.
   */
  async encryptRoomMessage(
    roomId: string,
    memberUserIds: string[],
    content: MatrixMessageContent,
  ): Promise<Record<string, unknown>> {
    if (this.closed) {
      throw new Error('Crypto engine is closed');
    }

    const recipients = Array.from(
      new Set([this.session.userId, ...memberUserIds].filter((id) => id && id.startsWith('@'))),
    );

    return this.runWithRoomLock(roomId, async () => {
      if (this.closed) {
        throw new Error('Crypto engine is closed');
      }

      // 1. Track all room members and fetch any unknown device lists via /keys/query
      await this.updateTrackedUsers(recipients);

      // 2. Claim one-time keys to establish 1:1 Olm sessions for any unestablished peer devices
      await this.claimMissingSessions(recipients);

      // 3. Share the Megolm outbound group session with all member devices
      const settings = new EncryptionSettings();
      settings.sharingStrategy = CollectStrategy.allDevices();

      const shareRequests = await this.machine.shareRoomKey(
        new RoomId(roomId),
        recipients.map((id) => new UserId(id)),
        settings,
      );

      for (const req of shareRequests) {
        if (this.closed) throw new Error('Crypto engine is closed');
        await this.executeOutgoingRequest(req);
      }

      // 4. Encrypt the plaintext room event with Megolm
      const encryptedJson = await this.machine.encryptRoomEvent(
        new RoomId(roomId),
        'm.room.message',
        JSON.stringify(content),
      );

      return JSON.parse(encryptedJson) as Record<string, unknown>;
    });
  }

  /**
   * Attempts to decrypt an incoming or historical `m.room.encrypted` timeline event.
   */
  async decryptRoomEvent(
    roomId: string,
    rawEvent: MatrixTimelineEvent,
  ): Promise<DecryptEventResult> {
    if (this.closed) {
      return { ok: false, error: 'Crypto engine unavailable' };
    }

    try {
      const settings = new DecryptionSettings(TrustRequirement.Untrusted);
      const decrypted = await this.machine.decryptRoomEvent(
        JSON.stringify(rawEvent),
        new RoomId(roomId),
        settings,
      );
      const parsed = JSON.parse(decrypted.event) as MatrixTimelineEvent;
      // Preserve event metadata from the outer wrapper if absent in inner payload
      const normalized: MatrixTimelineEvent = {
        ...parsed,
        event_id: parsed.event_id || rawEvent.event_id,
        sender: parsed.sender || rawEvent.sender,
        origin_server_ts: parsed.origin_server_ts || rawEvent.origin_server_ts,
        unsigned: parsed.unsigned || rawEvent.unsigned,
      };
      return { ok: true, decryptedEvent: normalized };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : 'Missing Megolm session key';
      return { ok: false, error: message };
    }
  }
}

/**
 * Encrypts a browser File using Matrix's AES-256-CTR + SHA-256 attachment format.
 * Returns the ciphertext File (to upload via /_matrix/media/v3/upload) and the
 * Matrix media encryption metadata (to pair with `url: content_uri` in `content.file`).
 */
export async function encryptMediaAttachment(file: File): Promise<{
  encryptedFile: File;
  encryptionInfo: Omit<MatrixEncryptedFile, 'url'>;
}> {
  await ensureCryptoWasmInitialized();
  const plainBytes = new Uint8Array(await file.arrayBuffer());
  const encrypted = Attachment.encrypt(plainBytes);
  try {
    const infoJson = encrypted.mediaEncryptionInfo;
    if (!infoJson) {
      throw new Error('Failed to generate media encryption metadata');
    }
    const encryptionInfo = JSON.parse(infoJson) as Omit<MatrixEncryptedFile, 'url'>;
    const cipherBytes = encrypted.encryptedData;
    const ownedBuffer = new Uint8Array(cipherBytes.byteLength);
    ownedBuffer.set(cipherBytes);
    const encryptedBlob = new Blob([ownedBuffer], { type: 'application/octet-stream' });
    const encryptedFile = new File([encryptedBlob], 'encrypted.bin', {
      type: 'application/octet-stream',
    });
    return { encryptedFile, encryptionInfo };
  } finally {
    encrypted.free();
  }
}

/**
 * Decrypts ciphertext attachment bytes using the `content.file` metadata
 * from a decrypted Matrix media message.
 */
export async function decryptMediaAttachmentBytes(
  cipherBytes: Uint8Array,
  encryptedFile: MatrixEncryptedFile,
): Promise<Uint8Array> {
  await ensureCryptoWasmInitialized();
  const wrapper = new EncryptedAttachment(cipherBytes, JSON.stringify(encryptedFile));
  try {
    return Attachment.decrypt(wrapper);
  } finally {
    wrapper.free();
  }
}
