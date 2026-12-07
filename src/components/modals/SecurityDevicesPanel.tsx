import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CryptoDeviceSummary, KeyBackupInfo } from '../../types';
import { useChat } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import { EmojiIcon } from '../common/UnifiedEmoji';
import { AppleInput } from '../common/AppleInput';

function formatFingerprint(key?: string): string {
  if (!key) return '—';
  return key.replace(/(.{4})/g, '$1 ').trim();
}

export const SecurityDevicesPanel: React.FC = () => {
  const {
    cryptoStatus,
    sasVerifications,
    getKeyBackupStatus,
    createServerKeyBackup,
    restoreServerKeyBackup,
    exportLocalRoomKeys,
    importLocalRoomKeys,
    listMyDevices,
    renameDevice,
    deleteDevice,
    setDeviceVerified,
    startDeviceVerification,
    acceptDeviceVerification,
    startSasOnVerification,
    confirmDeviceVerification,
    cancelDeviceVerification,
    pushToast,
  } = useChat();
  const { locale, t } = useI18n();

  const [backupInfo, setBackupInfo] = useState<KeyBackupInfo | null>(null);
  const [loadingBackup, setLoadingBackup] = useState(true);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);

  const [restoreInput, setRestoreInput] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [exportingKeys, setExportingKeys] = useState(false);
  const [importingKeys, setImportingKeys] = useState(false);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const [devices, setDevices] = useState<CryptoDeviceSummary[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editingDeviceName, setEditingDeviceName] = useState('');
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [deletePasswordDeviceId, setDeletePasswordDeviceId] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [sasBusyFlowId, setSasBusyFlowId] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  const refreshBackupStatus = useCallback(async () => {
    setLoadingBackup(true);
    try {
      const status = await getKeyBackupStatus();
      setBackupInfo(status);
    } catch {
      // ignore non-fatal fetch failures
    } finally {
      setLoadingBackup(false);
    }
  }, [getKeyBackupStatus]);

  const refreshDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const list = await listMyDevices();
      setDevices(list);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to load devices');
    } finally {
      setLoadingDevices(false);
    }
  }, [listMyDevices]);

  useEffect(() => {
    void refreshBackupStatus();
    void refreshDevices();
  }, [refreshBackupStatus, refreshDevices]);

  const handleCreateBackup = async () => {
    setPanelError(null);
    setCreatingBackup(true);
    try {
      const result = await createServerKeyBackup();
      setGeneratedRecoveryKey(result.recoveryKey);
      pushToast(
        'success',
        interpolate(t.security.backupCreatedSuccess, { version: result.version }),
      );
      await refreshBackupStatus();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to create key backup');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleCopyRecoveryKey = async () => {
    if (!generatedRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(generatedRecoveryKey);
      setCopiedRecoveryKey(true);
      window.setTimeout(() => setCopiedRecoveryKey(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreInput.trim()) return;
    setPanelError(null);
    setRestoring(true);
    try {
      const res = await restoreServerKeyBackup(restoreInput.trim());
      setRestoreInput('');
      pushToast(
        'success',
        interpolate(t.security.restoreSuccess, {
          imported: res.importedCount,
          total: res.totalCount,
        }),
      );
      await refreshBackupStatus();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to restore backup');
    } finally {
      setRestoring(false);
    }
  };

  const handleExportLocalKeys = async () => {
    setPanelError(null);
    setExportingKeys(true);
    try {
      const json = await exportLocalRoomKeys();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      a.download = `mote-room-keys-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast('success', t.security.exportKeysSuccess);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingKeys(false);
    }
  };

  const handleImportLocalKeys = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPanelError(null);
    setImportingKeys(true);
    try {
      const text = await file.text();
      const res = await importLocalRoomKeys(text);
      pushToast(
        'success',
        interpolate(t.security.importKeysSuccess, {
          imported: res.importedCount,
          total: res.totalCount,
        }),
      );
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImportingKeys(false);
    }
  };

  const handleSaveRename = async (deviceId: string) => {
    const trimmed = editingDeviceName.trim();
    if (!trimmed) return;
    setPanelError(null);
    setBusyDeviceId(deviceId);
    try {
      await renameDevice(deviceId, trimmed);
      setEditingDeviceId(null);
      pushToast('success', t.security.deviceRenamedSuccess);
      await refreshDevices();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Rename failed');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleToggleTrust = async (device: CryptoDeviceSummary) => {
    setPanelError(null);
    setBusyDeviceId(device.deviceId);
    try {
      await setDeviceVerified(device.deviceId, !device.isVerified);
      pushToast('success', t.security.deviceTrustUpdated);
      await refreshDevices();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Trust update failed');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleStartSas = async (deviceId: string) => {
    setPanelError(null);
    setBusyDeviceId(deviceId);
    try {
      await startDeviceVerification(deviceId);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Verification start failed');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleDeleteDevice = async (deviceId: string, password?: string) => {
    setPanelError(null);
    setBusyDeviceId(deviceId);
    try {
      const res = await deleteDevice(deviceId, password);
      if (res.requiresPassword) {
        setDeletePasswordDeviceId(deviceId);
        setDeletePassword('');
        return;
      }
      setDeletePasswordDeviceId(null);
      setDeletePassword('');
      pushToast('success', t.security.deviceDeletedSuccess);
      await refreshDevices();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to remove device');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const cryptoReady = cryptoStatus.state === 'ready';

  return (
    <div className="space-y-6">
      {panelError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="flex-1">{panelError}</span>
          <button
            type="button"
            onClick={() => setPanelError(null)}
            className="text-rose-500 hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Active SAS Verification Requests */}
      {sasVerifications.length > 0 && (
        <section className="rounded-xl border border-teal-600/35 dark:border-teal-400/35 bg-teal-50/70 dark:bg-teal-950/30 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.security.sasTitle}</span>
          </div>

          <div className="space-y-3">
            {sasVerifications.map((flow) => {
              const busy = sasBusyFlowId === flow.flowId;
              const deviceLabel = flow.otherDeviceId || flow.flowId.slice(0, 8);

              return (
                <div
                  key={flow.flowId}
                  className="rounded-xl bg-white dark:bg-[#141B24] border border-slate-200/90 dark:border-slate-800 p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {interpolate(
                        flow.isIncoming ? t.security.sasIncoming : t.security.sasOutgoing,
                        { deviceId: deviceLabel },
                      )}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{flow.phase}</span>
                  </div>

                  {flow.phase === 'requested' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {flow.isIncoming ? t.security.sasReadyHint : t.security.sasWaitingAccept}
                      </span>
                      <div className="flex items-center gap-2">
                        {flow.isIncoming && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setSasBusyFlowId(flow.flowId);
                              try {
                                await acceptDeviceVerification(flow.flowId);
                              } finally {
                                setSasBusyFlowId(null);
                              }
                            }}
                            className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-50"
                          >
                            {t.security.sasAcceptButton}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSasBusyFlowId(flow.flowId);
                            try {
                              await cancelDeviceVerification(flow.flowId);
                            } finally {
                              setSasBusyFlowId(null);
                            }
                          }}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {t.security.sasCancelButton}
                        </button>
                      </div>
                    </div>
                  )}

                  {flow.phase === 'ready' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {t.security.sasReadyHint}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSasBusyFlowId(flow.flowId);
                            try {
                              await startSasOnVerification(flow.flowId);
                            } finally {
                              setSasBusyFlowId(null);
                            }
                          }}
                          className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-50"
                        >
                          {t.security.sasStartButton}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSasBusyFlowId(flow.flowId);
                            try {
                              await cancelDeviceVerification(flow.flowId);
                            } finally {
                              setSasBusyFlowId(null);
                            }
                          }}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium"
                        >
                          {t.security.sasCancelButton}
                        </button>
                      </div>
                    </div>
                  )}

                  {flow.phase === 'showing-sas' && (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {t.security.sasCompareHint}
                      </p>
                      {flow.emojis && flow.emojis.length > 0 ? (
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                          {flow.emojis.map((item, idx) => (
                            <div
                              key={`${item.symbol}-${idx}`}
                              className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-2 px-1 text-center"
                            >
                              <div className="flex justify-center">
                                <EmojiIcon
                                  emoji={item.symbol}
                                  sizeClass="h-7 w-7"
                                  className="align-middle"
                                />
                              </div>
                              <div className="mt-1.5 text-[10px] text-slate-600 dark:text-slate-300 truncate">
                                {item.description}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : flow.decimals && flow.decimals.length > 0 ? (
                        <div className="font-mono text-lg tracking-widest text-center py-2 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                          {flow.decimals.join(' - ')}
                        </div>
                      ) : null}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSasBusyFlowId(flow.flowId);
                            try {
                              await cancelDeviceVerification(flow.flowId);
                            } finally {
                              setSasBusyFlowId(null);
                            }
                          }}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {t.security.sasCancelButton}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSasBusyFlowId(flow.flowId);
                            try {
                              await confirmDeviceVerification(flow.flowId);
                              await refreshDevices();
                            } finally {
                              setSasBusyFlowId(null);
                            }
                          }}
                          className="h-8 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t.security.sasMatchButton}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {flow.phase === 'waiting-other' && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                        <span>{t.security.sasWaitingOther}</span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void cancelDeviceVerification(flow.flowId)}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {t.security.sasCancelButton}
                      </button>
                    </div>
                  )}

                  {flow.phase === 'done' && (
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-300">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.security.sasDone}</span>
                    </div>
                  )}

                  {flow.phase === 'cancelled' && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t.security.sasCancelled}
                      {flow.cancelReason ? ` · ${flow.cancelReason}` : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* E2EE Key Backup & Recovery Section */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span>{t.security.keyBackupTitle}</span>
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t.security.keyBackupDesc}
            </p>
          </div>
        </div>

        {/* Backup Status Pill */}
        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#141B24] px-3 py-2 text-xs flex items-center justify-between gap-2">
          {loadingBackup ? (
            <span className="inline-flex items-center gap-2 text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{t.common.loading}</span>
            </span>
          ) : backupInfo?.localBackupEnabled ? (
            <span className="inline-flex items-center gap-2 text-teal-700 dark:text-teal-300 font-medium">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {interpolate(t.security.backupStatusActive, {
                  version: backupInfo.version || '1',
                  count: backupInfo.count ?? 0,
                })}
              </span>
            </span>
          ) : backupInfo?.hasServerBackup ? (
            <span className="inline-flex items-center gap-2 text-amber-700 dark:text-amber-300 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {interpolate(t.security.backupStatusServerOnly, {
                  version: backupInfo.version || '1',
                  count: backupInfo.count ?? 0,
                })}
              </span>
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              {t.security.backupStatusNone}
            </span>
          )}
        </div>

        {/* Newly Generated Recovery Key Display */}
        {generatedRecoveryKey && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/35 p-3 space-y-2">
            <p className="text-[11px] leading-relaxed font-medium text-amber-900 dark:text-amber-200">
              {t.security.recoveryKeyNotice}
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <code className="flex-1 rounded-lg bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/60 px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 break-all select-all">
                {generatedRecoveryKey}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyRecoveryKey()}
                className="h-10 sm:h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {copiedRecoveryKey ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedRecoveryKey ? t.common.copied : t.common.copy}</span>
              </button>
            </div>
          </div>
        )}

        {/* Create Backup + Restore Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-2">
            <button
              type="button"
              disabled={!cryptoReady || creatingBackup}
              onClick={() => void handleCreateBackup()}
              className="w-full h-9 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
            >
              {creatingBackup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>
                {creatingBackup ? t.security.creatingBackup : t.security.createBackupButton}
              </span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <AppleInput
                type="text"
                compact
                monospace
                containerClassName="flex-1 min-w-0"
                value={restoreInput}
                onChange={(e) => setRestoreInput(e.target.value)}
                placeholder={t.security.restoreInputPlaceholder}
                aria-label={t.security.restoreInputLabel}
              />
              <button
                type="button"
                disabled={!cryptoReady || restoring || !restoreInput.trim()}
                onClick={() => void handleRestoreBackup()}
                className="h-10 px-3.5 rounded-[14px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45 whitespace-nowrap inline-flex items-center justify-center gap-1.5"
              >
                {restoring && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{restoring ? t.security.restoring : t.security.restoreButton}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Local Room Keys JSON Export / Import */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
            {t.security.localKeysTitle}
          </span>
          <div className="flex items-center gap-2">
            <input
              ref={importFileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportLocalKeys(e)}
            />
            <button
              type="button"
              disabled={!cryptoReady || exportingKeys}
              onClick={() => void handleExportLocalKeys()}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45 inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.security.exportKeysButton}</span>
            </button>
            <button
              type="button"
              disabled={!cryptoReady || importingKeys}
              onClick={() => importFileRef.current?.click()}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45 inline-flex items-center gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.security.importKeysButton}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Signed-in Devices Management Section */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Laptop className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span>{t.security.devicesTitle}</span>
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t.security.devicesDesc}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDevices}
            onClick={() => void refreshDevices()}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
            <span>{t.security.refreshDevices}</span>
          </button>
        </div>

        {loadingDevices && devices.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t.common.loading}</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {devices.map((device) => {
              const isEditing = editingDeviceId === device.deviceId;
              const isBusy = busyDeviceId === device.deviceId;
              const needsPassword = deletePasswordDeviceId === device.deviceId;
              const deviceLabel = device.displayName || device.deviceId;
              const isMobileName = /mobile|ios|android|iphone|ipad/i.test(deviceLabel);

              return (
                <div
                  key={device.deviceId}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#141B24] p-3 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="mt-0.5 h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        {isMobileName ? (
                          <Smartphone className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Laptop className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                            <AppleInput
                              type="text"
                              compact
                              containerClassName="flex-1 min-w-[160px]"
                              value={editingDeviceName}
                              onChange={(e) => setEditingDeviceName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveRename(device.deviceId);
                                if (e.key === 'Escape') setEditingDeviceId(null);
                              }}
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveRename(device.deviceId)}
                              className="h-9 px-3 rounded-xl bg-teal-700 text-white text-[11px] font-medium"
                            >
                              {t.security.saveDeviceName}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDeviceId(null)}
                              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {deviceLabel}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {device.deviceId}
                            </span>
                            {device.isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
                                {t.security.currentDeviceBadge}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                device.isVerified
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {device.isVerified ? (
                                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <ShieldOff className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>
                                {device.isVerified
                                  ? t.security.verifiedBadge
                                  : t.security.unverifiedBadge}
                              </span>
                            </span>
                          </div>
                        )}

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          {device.ed25519Key && (
                            <div className="font-mono break-all text-[10.5px]">
                              {t.security.fingerprintLabel}: {formatFingerprint(device.ed25519Key)}
                            </div>
                          )}
                          {(device.lastSeenTs || device.lastSeenIp) && (
                            <div>
                              {t.security.lastSeenLabel}:{' '}
                              {device.lastSeenTs
                                ? new Date(device.lastSeenTs).toLocaleString(locale)
                                : ''}
                              {device.lastSeenIp ? ` · ${device.lastSeenIp}` : ''}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Device Row Actions */}
                    <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/80 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingDeviceId(device.deviceId);
                          setEditingDeviceName(device.displayName || device.deviceId);
                        }}
                        title={t.security.renameDevice}
                        className="h-8 sm:h-7 px-2.5 sm:px-2 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>{t.security.renameDevice}</span>
                      </button>

                      {!device.isCurrent && cryptoReady && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStartSas(device.deviceId)}
                            className="h-8 sm:h-7 px-2.5 sm:px-2 rounded-lg sm:rounded-md border border-teal-600/35 dark:border-teal-400/35 bg-teal-50/70 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>{t.security.verifySasButton}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleTrust(device)}
                            className="h-8 sm:h-7 px-2.5 sm:px-2 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {device.isVerified
                              ? t.security.untrustLocalButton
                              : t.security.trustLocalButton}
                          </button>
                        </>
                      )}

                      {!device.isCurrent && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteDevice(device.deviceId)}
                          title={t.security.signOutDeviceButton}
                          className="h-8 sm:h-7 px-2.5 sm:px-2 rounded-lg sm:rounded-md border border-rose-200 dark:border-rose-900/70 text-[11px] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{t.security.signOutDeviceButton}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* UIAA Password Prompt for Device Deletion */}
                  {needsPassword && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {interpolate(t.security.deletePasswordPrompt, {
                          deviceId: device.deviceId,
                        })}
                      </p>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <AppleInput
                          type="password"
                          compact
                          containerClassName="flex-1 min-w-[180px]"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && deletePassword) {
                              void handleDeleteDevice(device.deviceId, deletePassword);
                            }
                          }}
                          placeholder={t.security.deletePasswordPlaceholder}
                        />
                        <button
                          type="button"
                          disabled={isBusy || !deletePassword}
                          onClick={() => void handleDeleteDevice(device.deviceId, deletePassword)}
                          className="h-10 px-3.5 rounded-[14px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium disabled:opacity-45 whitespace-nowrap"
                        >
                          {t.security.confirmDeleteDevice}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletePasswordDeviceId(null);
                            setDeletePassword('');
                          }}
                          className="h-10 px-3 rounded-[14px] border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
