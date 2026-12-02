import React, { useEffect, useState } from 'react';
import { Download, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { formatFileSize, useI18n } from '../../i18n';

export const MediaLightbox: React.FC = () => {
  const { lightboxItem, closeLightbox } = useChat();
  const { t } = useI18n();
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
  }, [lightboxItem]);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === '+' || e.key === '=') setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)));
      if (e.key === '-') setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)));
      if (e.key === '0') setScale(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem, closeLightbox]);

  if (!lightboxItem) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lightboxItem.filename}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex flex-col"
      onClick={closeLightbox}
    >
      {/* Top Toolbar */}
      <div
        className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4 border-b border-white/10 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm">
          <span className="font-medium truncate">{lightboxItem.filename}</span>
          {lightboxItem.size ? (
            <>
              <span className="text-white/40" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-white/70 shrink-0">
                {formatFileSize(lightboxItem.size)}
              </span>
            </>
          ) : null}
          {lightboxItem.width && lightboxItem.height ? (
            <>
              <span className="hidden sm:inline text-white/40" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline font-mono tabular-nums text-white/70 shrink-0">
                {lightboxItem.width}×{lightboxItem.height}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}
            title={t.media.lightboxZoomOut}
            aria-label={t.media.lightboxZoomOut}
            className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="w-12 text-center font-mono tabular-nums text-xs text-white/80">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)))}
            title={t.media.lightboxZoomIn}
            aria-label={t.media.lightboxZoomIn}
            className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1)}
            title={t.media.lightboxReset}
            aria-label={t.media.lightboxReset}
            className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
          {lightboxItem.downloadUrl && (
            <a
              href={lightboxItem.downloadUrl}
              download={lightboxItem.filename}
              title={t.common.download}
              aria-label={t.common.download}
              className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={closeLightbox}
            title={t.common.close}
            aria-label={t.common.close}
            className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center Image Viewport */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-6">
        <img
          src={lightboxItem.src}
          alt={lightboxItem.alt}
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          style={{ transform: `scale(${scale})` }}
          className="max-h-full max-w-full object-contain rounded-lg transition-transform duration-150 select-none"
        />
      </div>
    </div>
  );
};
