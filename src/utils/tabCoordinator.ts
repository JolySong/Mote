import type { MatrixSyncResponse } from '../types';

export type TabCoordMessage =
  | { type: 'SYNC_RESPONSE'; tabId: string; sync: MatrixSyncResponse }
  | { type: 'SYNC_STATUS'; tabId: string; status: 'connecting' | 'connected' | 'reconnecting' | 'error'; error?: string | null }
  | { type: 'SIGNED_OUT'; tabId: string }
  | { type: 'CRYPTO_KEYS_IMPORTED'; tabId: string; roomIds?: string[] }
  | { type: 'DRAFT_UPDATED'; tabId: string; roomId: string; text: string };

export type TabCoordPayload = TabCoordMessage extends infer M
  ? M extends TabCoordMessage
    ? Omit<M, 'tabId'>
    : never
  : never;

/**
 * Coordinates multi-tab operation for the same Matrix session using
 * Web Locks API (single sync leader election) + BroadcastChannel
 * (relaying /sync payloads, sign-out, crypto key updates, and drafts).
 */
export class TabCoordinator {
  readonly tabId: string;
  private readonly channelName: string;
  private readonly lockName: string;
  private channel: BroadcastChannel | null = null;
  private leader = false;
  private closed = false;
  private releaseLeaderLock: (() => void) | null = null;
  private readonly onLeaderChange: (isLeader: boolean) => void;
  private readonly onMessage: (msg: TabCoordMessage) => void;

  constructor(
    sessionKey: string,
    callbacks: {
      onLeaderChange: (isLeader: boolean) => void;
      onMessage: (msg: TabCoordMessage) => void;
    },
  ) {
    this.tabId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const safeKey = sessionKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    this.channelName = `cw_tab_coord_${safeKey}`;
    this.lockName = `cw_sync_leader_${safeKey}`;
    this.onLeaderChange = callbacks.onLeaderChange;
    this.onMessage = callbacks.onMessage;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(this.channelName);
        this.channel.onmessage = (ev: MessageEvent<TabCoordMessage>) => {
          if (this.closed) return;
          const data = ev.data;
          if (!data || data.tabId === this.tabId) return;
          this.onMessage(data);
        };
      } catch {
        this.channel = null;
      }
    }

    this.acquireLeadership();
  }

  private acquireLeadership(): void {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks || typeof locks.request !== 'function' || !this.channel) {
      // Fallback: if Web Locks or BroadcastChannel is unavailable, every tab syncs independently
      this.leader = true;
      this.onLeaderChange(true);
      return;
    }

    void locks
      .request(this.lockName, () => {
        if (this.closed) return Promise.resolve();
        this.leader = true;
        this.onLeaderChange(true);
        return new Promise<void>((resolve) => {
          this.releaseLeaderLock = resolve;
        });
      })
      .catch(() => {
        if (!this.closed && !this.leader) {
          this.leader = true;
          this.onLeaderChange(true);
        }
      });
  }

  isLeader(): boolean {
    return this.leader;
  }

  broadcast(payload: TabCoordPayload): void {
    if (this.closed || !this.channel) return;
    try {
      this.channel.postMessage({ ...payload, tabId: this.tabId });
    } catch {
      // Ignore postMessage serialization failures
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.leader = false;
    if (this.releaseLeaderLock) {
      this.releaseLeaderLock();
      this.releaseLeaderLock = null;
    }
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // ignore
      }
      this.channel = null;
    }
  }
}

/**
 * Runs a sensitive IndexedDB crypto operation inside a cross-tab Web Lock
 * to avoid concurrent WASM crypto store contention across tabs.
 */
export async function withCryptoStoreLock<T>(
  lockKey: string,
  task: () => Promise<T>,
): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks || typeof locks.request !== 'function') {
    return task();
  }
  return locks.request(`cw_crypto_op_${lockKey}`, () => task());
}
