import {
  Attachment,
  BackupDecryptionKey,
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
  LocalTrust,
  OlmMachine,
  RequestType,
  RoomId,
  RoomKeyInfo,
  RoomMessageRequest,
  Sas,
  SignatureUploadRequest,
  ToDeviceRequest,
  TrustRequirement,
  UserId,
  VerificationMethod,
  VerificationRequest,
  initAsync,
} from '@matrix-org/matrix-sdk-crypto-wasm';
import type {
  KeyBackupInfo,
  MatrixEncryptedFile,
  MatrixMessageContent,
  MatrixSession,
  MatrixSyncResponse,
  MatrixTimelineEvent,
  SasVerificationState,
} from '../../types';
import {
  createRoomKeysVersion,
  fetchBackedUpRoomKeys,
  fetchRoomKeysVersion,
  rawMatrixRequest,
} from './client';
import { withCryptoStoreLock } from '../../utils/tabCoordinator';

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

export interface OwnCryptoDeviceRecord {
  deviceId: string;
  displayName?: string;
  ed25519Key?: string;
  isVerified: boolean;
  isLocallyTrusted: boolean;
  isCrossSigningTrusted: boolean;
  isBlacklisted: boolean;
}

export class MatrixCryptoManager {
  private readonly session: MatrixSession;
  private readonly machine: OlmMachine;
  private readonly storeName: string;
  private closed = false;
  private outgoingChain: Promise<void> = Promise.resolve();
  private claimChain: Promise<void> = Promise.resolve();
  private readonly roomLocks = new Map<string, Promise<void>>();
  private readonly onVerificationChanged?: () => void;

  readonly ed25519Key: string;
  readonly curve25519Key: string;

  private constructor(
    session: MatrixSession,
    machine: OlmMachine,
    storeName: string,
    ed25519Key: string,
    curve25519Key: string,
    onVerificationChanged?: () => void,
  ) {
    this.session = session;
    this.machine = machine;
    this.storeName = storeName;
    this.ed25519Key = ed25519Key;
    this.curve25519Key = curve25519Key;
    this.onVerificationChanged = onVerificationChanged;
  }

  static async create(
    session: MatrixSession,
    onRoomKeysUpdated?: (roomIds: string[]) => void,
    onVerificationChanged?: () => void,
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

    const manager = new MatrixCryptoManager(
      session,
      machine,
      storeName,
      ed25519Key,
      curve25519Key,
      onVerificationChanged,
    );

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

    // Resume local key backup automatically if previously saved in IndexedDB crypto store
    try {
      const savedBackup = await machine.getBackupKeys();
      if (savedBackup.decryptionKey && savedBackup.backupVersion) {
        const pubKey = savedBackup.decryptionKey.megolmV1PublicKey.publicKeyBase64;
        await machine.enableBackupV1(pubKey, savedBackup.backupVersion);
      }
    } catch {
      // Ignore if no backup is configured yet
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
   * Serialized across tabs via Web Locks so multi-tab sessions don't fight over IndexedDB.
   */
  async receiveSyncChanges(sync: MatrixSyncResponse): Promise<void> {
    if (this.closed) return;

    await withCryptoStoreLock(this.storeName, async () => {
      if (this.closed) return;

      const toDeviceEvents = sync.to_device?.events || [];
      const toDeviceJson = JSON.stringify(toDeviceEvents);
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

      const hasVerificationEvent = toDeviceEvents.some((ev) => {
        const type = typeof ev.type === 'string' ? ev.type : '';
        return type.startsWith('m.key.verification.');
      });
      if (hasVerificationEvent) {
        this.onVerificationChanged?.();
      }

      // Claim any missing Olm sessions needed to answer key requests, then flush outgoing requests
      await this.claimMissingSessions([]);
      await this.flushOutgoingRequests();
      // Opportunistically upload newly created room keys to backup if enabled
      await this.syncPendingBackupKeys().catch(() => {});
    });
  }

  async updateTrackedUsers(userIds: string[]): Promise<void> {
    if (this.closed || userIds.length === 0) return;
    const validIds = Array.from(
      new Set(userIds.filter((id) => typeof id === 'string' && id.startsWith('@'))),
    );
    if (validIds.length === 0) return;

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
   * Encrypts any Matrix room event type (e.g., `m.room.message`, `m.reaction`)
   * with Megolm after ensuring member device lists and Olm sessions are ready.
   */
  async encryptRoomEvent(
    roomId: string,
    memberUserIds: string[],
    eventType: string,
    content: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    if (this.closed) {
      throw new Error('Crypto engine is closed');
    }

    const recipients = Array.from(
      new Set([this.session.userId, ...memberUserIds].filter((id) => id && id.startsWith('@'))),
    );

    return this.runWithRoomLock(roomId, async () =>
      withCryptoStoreLock(this.storeName, async () => {
        if (this.closed) {
          throw new Error('Crypto engine is closed');
        }

        await this.updateTrackedUsers(recipients);
        await this.claimMissingSessions(recipients);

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

        const encryptedJson = await this.machine.encryptRoomEvent(
          new RoomId(roomId),
          eventType,
          JSON.stringify(content),
        );

        // Opportunistically back up new outbound session key
        void this.syncPendingBackupKeys().catch(() => {});

        return JSON.parse(encryptedJson) as Record<string, unknown>;
      }),
    );
  }

  async encryptRoomMessage(
    roomId: string,
    memberUserIds: string[],
    content: MatrixMessageContent,
  ): Promise<Record<string, unknown>> {
    return this.encryptRoomEvent(
      roomId,
      memberUserIds,
      'm.room.message',
      content as unknown as Record<string, unknown>,
    );
  }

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

  // ===================== Key Backup & Recovery Key =====================

  async getKeyBackupStatus(): Promise<KeyBackupInfo> {
    if (this.closed) {
      return { hasServerBackup: false, localBackupEnabled: false };
    }
    const [serverVersion, localKeys] = await Promise.all([
      fetchRoomKeysVersion(this.session).catch(() => null),
      this.machine.getBackupKeys().catch(() => null),
    ]);
    const localEnabled = Boolean(
      localKeys?.decryptionKey &&
        localKeys?.backupVersion &&
        (!serverVersion || localKeys.backupVersion === serverVersion.version),
    );
    return {
      hasServerBackup: Boolean(serverVersion),
      version: serverVersion?.version,
      count: serverVersion?.count,
      algorithm: serverVersion?.algorithm,
      localBackupEnabled: localEnabled,
    };
  }

  /**
   * Creates a new Megolm v1 key backup on the homeserver, enables auto-backup locally,
   * uploads all existing room keys, and returns the Base64 Recovery Key for the user to save.
   */
  async createServerKeyBackup(): Promise<{ version: string; recoveryKey: string; backedUpCount: number }> {
    if (this.closed) throw new Error('Crypto engine is closed');
    const key = BackupDecryptionKey.createRandomKey();
    const recoveryKey = key.toBase64();
    const publicKeyBase64 = key.megolmV1PublicKey.publicKeyBase64;

    const { version } = await createRoomKeysVersion(this.session, publicKeyBase64);
    await this.machine.saveBackupDecryptionKey(key, version);
    await this.machine.enableBackupV1(publicKeyBase64, version);

    const backedUpCount = await this.syncPendingBackupKeys();
    return { version, recoveryKey, backedUpCount };
  }

  async syncPendingBackupKeys(): Promise<number> {
    if (this.closed) return 0;
    let uploadedBatches = 0;
    for (let i = 0; i < 20; i++) {
      const req = await this.machine.backupRoomKeys();
      if (!req || this.closed) break;
      await this.executeOutgoingRequest(req);
      uploadedBatches += 1;
    }
    return uploadedBatches;
  }

  /**
   * Restores Megolm room keys from the homeserver key backup using the user's Recovery Key
   * (accepts raw Base64 recovery key or whitespace-grouped Base64).
   */
  async restoreServerKeyBackup(recoveryKeyInput: string): Promise<{
    importedCount: number;
    totalCount: number;
    version: string;
  }> {
    if (this.closed) throw new Error('Crypto engine is closed');
    const cleanedKey = recoveryKeyInput.replace(/\s+/g, '');
    if (!cleanedKey) throw new Error('Recovery key is required');

    const serverVersion = await fetchRoomKeysVersion(this.session);
    if (!serverVersion) {
      throw new Error('No key backup found on homeserver');
    }

    const decryptionKey = BackupDecryptionKey.fromBase64(cleanedKey);
    const derivedPubKey = decryptionKey.megolmV1PublicKey.publicKeyBase64;
    if (serverVersion.auth_data?.public_key && serverVersion.auth_data.public_key !== derivedPubKey) {
      throw new Error('Recovery key does not match the server backup version');
    }

    const backupPayload = await fetchBackedUpRoomKeys(this.session, serverVersion.version);
    const roomsMap = new Map<RoomId, Map<string, unknown>>();
    let totalCount = 0;

    for (const [roomIdStr, roomData] of Object.entries(backupPayload.rooms || {})) {
      const sessionMap = new Map<string, unknown>();
      for (const [sessionId, sessionEntry] of Object.entries(roomData.sessions || {})) {
        totalCount += 1;
        try {
          const decryptedJson = decryptionKey.decryptV1(
            sessionEntry.session_data.ephemeral,
            sessionEntry.session_data.mac,
            sessionEntry.session_data.ciphertext,
          );
          const sessionObj = JSON.parse(decryptedJson) as Record<string, unknown>;
          sessionMap.set(sessionId, {
            ...sessionObj,
            first_message_index: sessionEntry.first_message_index,
            forwarded_count: sessionEntry.forwarded_count,
            is_verified: sessionEntry.is_verified,
          });
        } catch {
          // Skip corrupt or mismatched session entry
        }
      }
      if (sessionMap.size > 0) {
        roomsMap.set(new RoomId(roomIdStr), sessionMap);
      }
    }

    let importedCount = 0;
    if (roomsMap.size > 0) {
      const importResult = await this.machine.importBackedUpRoomKeys(
        roomsMap,
        () => {},
        serverVersion.version,
      );
      importedCount = Number(importResult.importedCount);
    }

    // Save the verified recovery key locally and enable continuous backup
    await this.machine.saveBackupDecryptionKey(decryptionKey, serverVersion.version);
    await this.machine.enableBackupV1(derivedPubKey, serverVersion.version);

    return {
      importedCount,
      totalCount,
      version: serverVersion.version,
    };
  }

  async exportLocalRoomKeysJson(): Promise<string> {
    if (this.closed) throw new Error('Crypto engine is closed');
    return this.machine.exportRoomKeys(() => true);
  }

  async importLocalRoomKeysJson(jsonText: string): Promise<{ importedCount: number; totalCount: number }> {
    if (this.closed) throw new Error('Crypto engine is closed');
    const result = await this.machine.importExportedRoomKeys(jsonText, () => {});
    return {
      importedCount: Number(result.importedCount),
      totalCount: Number(result.totalCount),
    };
  }

  // ===================== Device Management & SAS Verification =====================

  async getOwnCryptoDevices(): Promise<OwnCryptoDeviceRecord[]> {
    if (this.closed) return [];
    await this.updateTrackedUsers([this.session.userId]);
    const userDevices = await this.machine.getUserDevices(new UserId(this.session.userId), 5);
    const list = userDevices.devices();
    return list.map((dev) => ({
      deviceId: dev.deviceId.toString(),
      displayName: dev.displayName,
      ed25519Key: dev.ed25519Key?.toBase64(),
      isVerified: dev.isVerified(),
      isLocallyTrusted: dev.isLocallyTrusted(),
      isCrossSigningTrusted: dev.isCrossSigningTrusted(),
      isBlacklisted: dev.isBlacklisted(),
    }));
  }

  async setDeviceLocalTrust(deviceId: string, verified: boolean): Promise<void> {
    if (this.closed) throw new Error('Crypto engine is closed');
    const device = await this.machine.getDevice(
      new UserId(this.session.userId),
      new DeviceId(deviceId),
      5,
    );
    if (!device) {
      throw new Error('Device encryption keys not found yet');
    }
    await device.setLocalTrust(verified ? LocalTrust.Verified : LocalTrust.Unset);
  }

  async startDeviceSasVerification(targetDeviceId: string): Promise<SasVerificationState> {
    if (this.closed) throw new Error('Crypto engine is closed');
    await this.updateTrackedUsers([this.session.userId]);
    const device = await this.machine.getDevice(
      new UserId(this.session.userId),
      new DeviceId(targetDeviceId),
      5,
    );
    if (!device) {
      throw new Error('Target device keys not found');
    }
    const [request, outgoingReq] = device.requestVerification([VerificationMethod.SasV1]);
    request.registerChangesCallback(async () => {
      this.onVerificationChanged?.();
    });
    await this.executeOutgoingRequest(outgoingReq);
    this.onVerificationChanged?.();
    return this.mapVerificationRequestToState(request);
  }

  getActiveSasVerifications(): SasVerificationState[] {
    if (this.closed) return [];
    const requests = this.machine.getVerificationRequests(new UserId(this.session.userId));
    return requests
      .filter((req) => !req.isPassive())
      .map((req) => this.mapVerificationRequestToState(req));
  }

  async acceptSasVerification(flowId: string): Promise<void> {
    if (this.closed) return;
    const req = this.machine.getVerificationRequest(new UserId(this.session.userId), flowId);
    if (!req) return;
    req.registerChangesCallback(async () => {
      this.onVerificationChanged?.();
    });

    if (!req.isReady() && !req.isDone() && !req.isCancelled()) {
      const acceptReq = req.acceptWithMethods([VerificationMethod.SasV1]);
      if (acceptReq) {
        await this.executeOutgoingRequest(acceptReq as OutgoingRequestItem);
      }
    }

    const ver = req.getVerification();
    if (ver instanceof Sas) {
      const acceptSas = ver.accept();
      if (acceptSas) {
        await this.executeOutgoingRequest(acceptSas as OutgoingRequestItem);
      }
    } else if (req.isReady()) {
      const started = await req.startSas();
      if (started) {
        const [, outReq] = started;
        await this.executeOutgoingRequest(outReq as OutgoingRequestItem);
      }
    }
    this.onVerificationChanged?.();
  }

  async startSasOnReadyRequest(flowId: string): Promise<void> {
    if (this.closed) return;
    const req = this.machine.getVerificationRequest(new UserId(this.session.userId), flowId);
    if (!req || !req.isReady()) return;
    const started = await req.startSas();
    if (started) {
      const [sas, outReq] = started;
      sas.registerChangesCallback(async () => {
        this.onVerificationChanged?.();
      });
      await this.executeOutgoingRequest(outReq as OutgoingRequestItem);
    }
    this.onVerificationChanged?.();
  }

  async confirmSasMatch(flowId: string): Promise<void> {
    if (this.closed) return;
    const ver = this.machine.getVerification(new UserId(this.session.userId), flowId);
    if (!(ver instanceof Sas)) return;
    const outReqs = await ver.confirm();
    for (const r of outReqs) {
      await this.executeOutgoingRequest(r as OutgoingRequestItem);
    }
    await this.flushOutgoingRequests();
    this.onVerificationChanged?.();
  }

  async cancelSasVerification(flowId: string): Promise<void> {
    if (this.closed) return;
    const ver = this.machine.getVerification(new UserId(this.session.userId), flowId);
    if (ver instanceof Sas) {
      const cancelReq = ver.cancel();
      if (cancelReq) {
        await this.executeOutgoingRequest(cancelReq as OutgoingRequestItem);
      }
    } else {
      const req = this.machine.getVerificationRequest(new UserId(this.session.userId), flowId);
      const cancelReq = req?.cancel();
      if (cancelReq) {
        await this.executeOutgoingRequest(cancelReq as OutgoingRequestItem);
      }
    }
    this.onVerificationChanged?.();
  }

  private mapVerificationRequestToState(req: VerificationRequest): SasVerificationState {
    const ver = req.getVerification();
    let phase: SasVerificationState['phase'] = 'requested';
    let emojis: Array<{ symbol: string; description: string }> | undefined;
    let decimals: number[] | undefined;
    let cancelReason: string | undefined;

    if (req.isCancelled()) {
      phase = 'cancelled';
      cancelReason = req.cancelInfo?.reason();
    } else if (req.isDone()) {
      phase = 'done';
    } else if (ver instanceof Sas) {
      if (ver.isCancelled()) {
        phase = 'cancelled';
        cancelReason = ver.cancelInfo()?.reason();
      } else if (ver.isDone()) {
        phase = 'done';
      } else if (ver.haveWeConfirmed()) {
        phase = 'waiting-other';
      } else if (ver.canBePresented()) {
        phase = 'showing-sas';
        const rawEmojis = ver.emoji();
        if (rawEmojis && rawEmojis.length > 0) {
          emojis = rawEmojis.map((e) => ({
            symbol: e.symbol,
            description: e.description,
          }));
        }
        const rawDecimals = ver.decimals();
        if (rawDecimals && rawDecimals.length > 0) {
          decimals = Array.from(rawDecimals);
        }
      } else {
        phase = 'ready';
      }
    } else if (req.isReady()) {
      phase = 'ready';
    }

    return {
      flowId: req.flowId,
      userId: req.otherUserId.toString(),
      otherDeviceId: req.otherDeviceId?.toString(),
      phase,
      isIncoming: !req.weStarted(),
      emojis,
      decimals,
      cancelReason,
    };
  }
}

/**
 * Encrypts a browser File using Matrix's AES-256-CTR + SHA-256 attachment format.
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
