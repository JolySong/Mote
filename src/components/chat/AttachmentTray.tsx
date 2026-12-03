import React from 'react';
import { FileText, Film, Music, X } from 'lucide-react';
import type { PendingAttachment } from '../../types';
import { formatFileSize, interpolate, useI18n } from '../../i18n';

interface AttachmentTrayProps {
  attachments: PendingAttachment[];
  onRemove: (id: string) => void;
}

export const AttachmentTray: React.FC<AttachmentTrayProps> = ({ attachments, onRemove }) => {
  const { t } = useI18n();
  if (attachments.length === 0) return null;

  const hasNonImage = attachments.some((att) => att.kind !== 'image');

  return (
    <div className="pb-2.5 space-y-2">
      {hasNonImage && (
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {interpolate(t.composer.attachmentCount, { count: attachments.length })}
        </div>
      )}
      <div className="flex items-end gap-2.5 overflow-x-auto pb-1">
        {attachments.map((att) =>
          att.kind === 'image' && att.previewUrl ? (
            <div
              key={att.id}
              className="relative shrink-0 rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => onRemove(att.id)}
                aria-label={t.common.remove}
                title={t.common.remove}
                className="absolute top-1.5 right-1.5 z-10 h-6 w-6 rounded-md bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <img
                src={att.previewUrl}
                alt={att.file.name}
                className="block h-24 w-auto max-w-48 object-contain"
              />
            </div>
          ) : (
            <div
              key={att.id}
              className="relative w-44 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/70 p-2 flex flex-col gap-2"
            >
              <button
                type="button"
                onClick={() => onRemove(att.id)}
                aria-label={t.common.remove}
                title={t.common.remove}
                className="absolute top-1.5 right-1.5 z-10 h-6 w-6 rounded-md bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {att.kind === 'video' && att.previewUrl ? (
                <div className="relative h-24 w-full rounded-lg overflow-hidden bg-slate-950">
                  <video
                    src={att.previewUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute bottom-1.5 left-1.5 h-5 w-5 rounded bg-black/70 text-white flex items-center justify-center">
                    <Film className="h-3 w-3" aria-hidden="true" />
                  </div>
                </div>
              ) : (
                <div className="h-24 w-full rounded-lg bg-slate-200/70 dark:bg-slate-800/80 flex items-center justify-center text-slate-500 dark:text-slate-400">
                  {att.kind === 'audio' ? (
                    <Music className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <FileText className="h-6 w-6" aria-hidden="true" />
                  )}
                </div>
              )}

              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  {att.file.name}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span>{formatFileSize(att.file.size)}</span>
                  {att.width && att.height ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {att.width}×{att.height}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
};
