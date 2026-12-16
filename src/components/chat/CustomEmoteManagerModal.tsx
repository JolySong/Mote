import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CustomEmoteItem, CustomEmoteUsage } from '../../types';
import { sanitizeEmoteShortcode, validateEmoteFile } from '../../api/matrix';
import { useChatActions, useCustomEmotes } from '../../store/chatStore';
import { interpolate, useI18n } from '../../i18n';
import { MxcEmoteImage } from '../common/MxcEmoteImage';

interface CustomEmoteManagerModalProps {
  open: boolean;
  onClose: () => void;
}

type UsagePreset = 'both' | 'sticker' | 'inline';

function usageToPreset(usage: CustomEmoteUsage[]): UsagePreset {
  const hasSticker = usage.includes('sticker');
  const hasInline = usage.includes('emoticon');
  if (hasSticker && hasInline) return 'both';
  if (hasSticker) return 'sticker';
  return 'inline';
}

function presetToUsage(preset: UsagePreset): CustomEmoteUsage[] {
  if (preset === 'sticker') return ['sticker'];
  if (preset === 'inline') return ['emoticon'];
  return ['sticker', 'emoticon'];
}

export const CustomEmoteManagerModal: React.FC<CustomEmoteManagerModalProps> = ({
  open,
  onClose,
}) => {
  const { t } = useI18n();
  const customEmotes = useCustomEmotes();
  const { addCustomEmote, updateCustomEmote, removeCustomEmote, pushToast } = useChatActions();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [uploadingState, setUploadingState] = useState<{ done: number; total: number } | null>(null);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editShortcode, setEditShortcode] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editPreset, setEditPreset] = useState<UsagePreset>('both');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  const filteredEmotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customEmotes;
    return customEmotes.filter(
      (item) =>
        item.shortcode.toLowerCase().includes(q) ||
        (item.body && item.body.toLowerCase().includes(q)),
    );
  }, [customEmotes, search]);

  if (!open) return null;

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const validFiles: File[] = [];
    for (const file of Array.from(files)) {
      try {
        validateEmoteFile(file);
        validFiles.push(file);
      } catch (err) {
        pushToast(
          'error',
          `${file.name}: ${err instanceof Error ? err.message : 'Unsupported file'}`,
        );
      }
    }
    if (validFiles.length === 0) return;

    setUploadingState({ done: 0, total: validFiles.length });
    let added = 0;

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const baseName = file.name.replace(/\.[^.]+$/, '').trim();
      const suggested = sanitizeEmoteShortcode(baseName) || 'sticker';
      try {
        await addCustomEmote({
          file,
          shortcode: suggested,
          body: baseName || suggested,
          usage: ['sticker', 'emoticon'],
        });
        added += 1;
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? err.message : `${file.name} upload failed`,
        );
      }
      setUploadingState({ done: i + 1, total: validFiles.length });
    }

    setUploadingState(null);
    if (added > 0) {
      pushToast('success', interpolate(t.stickers.managerUploadSuccess, { count: added }));
    }
  };

  const startEditing = (item: CustomEmoteItem) => {
    setConfirmDeleteCode(null);
    setEditingCode(item.shortcode);
    setEditShortcode(item.shortcode);
    setEditBody(item.body || item.shortcode);
    setEditPreset(usageToPreset(item.usage));
  };

  const handleSaveEdit = async (oldShortcode: string) => {
    setSavingEdit(true);
    try {
      await updateCustomEmote(oldShortcode, {
        shortcode: editShortcode,
        body: editBody,
        usage: presetToUsage(editPreset),
      });
      setEditingCode(null);
      pushToast('success', t.stickers.managerUpdateSuccess);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (shortcode: string) => {
    setDeletingCode(shortcode);
    try {
      await removeCustomEmote(shortcode);
      if (editingCode === shortcode) {
        setEditingCode(null);
      }
      setConfirmDeleteCode(null);
      pushToast('success', t.stickers.managerDeleteSuccess);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingCode(null);
    }
  };

  const usageLabel = (usage: CustomEmoteUsage[]) => {
    const preset = usageToPreset(usage);
    if (preset === 'both') return t.stickers.managerUsageBoth;
    if (preset === 'sticker') return t.stickers.managerUsageSticker;
    return t.stickers.managerUsageInline;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.stickers.managerTitle}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88dvh] sm:max-h-[82dvh] rounded-t-[26px] sm:rounded-2xl bg-white dark:bg-[#141B24] border-t sm:border border-slate-200/90 dark:border-slate-700/80 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.stickers.managerTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.stickers.managerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Upload & Search Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={Boolean(uploadingState)}
              onClick={() => fileInputRef.current?.click()}
              className="h-11 sm:h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors shrink-0 whitespace-nowrap"
            >
              {uploadingState ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {interpolate(t.stickers.managerUploading, {
                      done: uploadingState.done,
                      total: uploadingState.total,
                    })}
                  </span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{t.stickers.managerUploadButton}</span>
                </>
              )}
            </button>

            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.stickers.managerSearchPlaceholder}
                className="w-full h-11 sm:h-9 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#1A222E] pl-8 pr-3 text-sm sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.stickers.managerUploadHint} · {customEmotes.length}
          </p>
        </div>

        {/* Emote List */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-2.5">
          {filteredEmotes.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-400 dark:text-slate-500">
              {t.stickers.managerEmpty}
            </div>
          ) : (
            filteredEmotes.map((item) => {
              const isEditing = editingCode === item.shortcode;
              const isConfirmingDelete = confirmDeleteCode === item.shortcode;
              const isDeleting = deletingCode === item.shortcode;

              return (
                <div
                  key={item.shortcode}
                  className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-[#18202C] p-3 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 rounded-xl bg-slate-100/90 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 flex items-center justify-center p-1.5 shrink-0">
                      <MxcEmoteImage
                        mxcUrl={item.url}
                        alt={`:${item.shortcode}:`}
                        title={item.body || item.shortcode}
                        className="max-h-full max-w-full"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        :{item.shortcode}:
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {item.body || item.shortcode}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        {usageLabel(item.usage)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingCode(null) : startEditing(item))}
                        aria-label={t.chat.editAction}
                        className="h-9 w-9 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {isConfirmingDelete ? (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDelete(item.shortcode)}
                          className="h-9 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <span>{t.stickers.managerDeleteConfirm}</span>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCode(item.shortcode)}
                          aria-label={t.stickers.managerDelete}
                          className="h-9 w-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {t.stickers.managerShortcodeLabel}
                          </span>
                          <input
                            type="text"
                            value={editShortcode}
                            onChange={(e) => setEditShortcode(e.target.value)}
                            className="w-full h-10 sm:h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {t.stickers.managerDescLabel}
                          </span>
                          <input
                            type="text"
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                            className="w-full h-10 sm:h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/70 dark:border-slate-800">
                          {(
                            [
                              { id: 'both', label: t.stickers.managerUsageBoth },
                              { id: 'sticker', label: t.stickers.managerUsageSticker },
                              { id: 'inline', label: t.stickers.managerUsageInline },
                            ] as Array<{ id: UsagePreset; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEditPreset(opt.id)}
                              className={`h-8 sm:h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                                editPreset === opt.id
                                  ? 'bg-white dark:bg-[#1E2735] text-teal-700 dark:text-teal-300 shadow-2xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCode(null)}
                            className="h-9 sm:h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(item.shortcode)}
                            className="h-9 sm:h-8 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {savingEdit ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{t.stickers.managerSave}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
