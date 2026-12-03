import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Maximize2, RotateCcw, Scissors, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  type CapturedScreenFrame,
  type PixelCropRect,
  cropImageToPngFile,
} from '../../utils/screenshot';

interface NormalizedRect {
  x: number; // 0..1 relative to image width
  y: number; // 0..1 relative to image height
  w: number; // 0..1
  h: number; // 0..1
}

type DragState =
  | {
      mode: 'draw';
      startX: number;
      startY: number;
    }
  | {
      mode: 'move';
      offsetX: number;
      offsetY: number;
      originW: number;
      originH: number;
    };

interface ScreenshotCropModalProps {
  frame: CapturedScreenFrame | null;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export const ScreenshotCropModal: React.FC<ScreenshotCropModalProps> = ({
  frame,
  onCancel,
  onConfirm,
}) => {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [selection, setSelection] = useState<NormalizedRect | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setSelection(null);
    setDragState(null);
    setExporting(false);
  }, [frame]);

  const toPixelRect = useCallback(
    (rect: NormalizedRect, currentFrame: CapturedScreenFrame): PixelCropRect => ({
      x: Math.round(rect.x * currentFrame.width),
      y: Math.round(rect.y * currentFrame.height),
      width: Math.max(1, Math.round(rect.w * currentFrame.width)),
      height: Math.max(1, Math.round(rect.h * currentFrame.height)),
    }),
    [],
  );

  const handleExport = useCallback(
    async (fullScreen = false) => {
      if (!frame || exporting) return;
      setExporting(true);
      try {
        const cropRect =
          !fullScreen && selection && selection.w > 0.004 && selection.h > 0.004
            ? toPixelRect(selection, frame)
            : undefined;
        const file = await cropImageToPngFile(frame.objectUrl, cropRect);
        onConfirm(file);
      } finally {
        setExporting(false);
      }
    },
    [frame, exporting, selection, toPixelRect, onConfirm],
  );

  useEffect(() => {
    if (!frame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter' && selection && selection.w > 0.004 && selection.h > 0.004) {
        e.preventDefault();
        void handleExport(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [frame, selection, onCancel, handleExport]);

  if (!frame) return null;

  const getRelativePoint = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: clamp01((clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((clientY - rect.top) / Math.max(1, rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || exporting) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);

    // If clicking inside an existing selection, reposition it; otherwise start a fresh selection
    if (
      selection &&
      pt.x >= selection.x &&
      pt.x <= selection.x + selection.w &&
      pt.y >= selection.y &&
      pt.y <= selection.y + selection.h
    ) {
      setDragState({
        mode: 'move',
        offsetX: pt.x - selection.x,
        offsetY: pt.y - selection.y,
        originW: selection.w,
        originH: selection.h,
      });
    } else {
      setDragState({
        mode: 'draw',
        startX: pt.x,
        startY: pt.y,
      });
      setSelection({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = getRelativePoint(e.clientX, e.clientY);

    if (dragState.mode === 'draw') {
      const x = Math.min(dragState.startX, pt.x);
      const y = Math.min(dragState.startY, pt.y);
      const w = Math.abs(pt.x - dragState.startX);
      const h = Math.abs(pt.y - dragState.startY);
      setSelection({ x, y, w, h });
    } else {
      const nextX = Math.max(0, Math.min(1 - dragState.originW, pt.x - dragState.offsetX));
      const nextY = Math.max(0, Math.min(1 - dragState.originH, pt.y - dragState.offsetY));
      setSelection({
        x: nextX,
        y: nextY,
        w: dragState.originW,
        h: dragState.originH,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
    setSelection((prev) => {
      if (!prev || prev.w < 0.008 || prev.h < 0.008) return null;
      return prev;
    });
  };

  const hasValidSelection = Boolean(selection && selection.w >= 0.008 && selection.h >= 0.008);
  const pixelRect = hasValidSelection && selection ? toPixelRect(selection, frame) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.composer.screenshot}
      className="fixed inset-0 z-[80] bg-slate-950/92 backdrop-blur-sm flex flex-col select-none"
    >
      {/* Top Toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-teal-500/15 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
            <Scissors className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">{t.composer.screenshot}</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {pixelRect
                  ? `${pixelRect.width} × ${pixelRect.height} px`
                  : `${frame.width} × ${frame.height} px`}
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">{t.composer.screenshotHint}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport(true)}
            className="h-9 px-3 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.composer.screenshotFullScreen}</span>
          </button>

          {hasValidSelection && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => setSelection(null)}
              className="h-9 px-3 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.composer.screenshotReselect}</span>
            </button>
          )}

          <button
            type="button"
            disabled={exporting}
            onClick={onCancel}
            className="h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.cancel}</span>
          </button>

          <button
            type="button"
            disabled={exporting || !hasValidSelection}
            onClick={() => void handleExport(false)}
            className="h-9 px-3.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{t.composer.screenshotConfirm}</span>
          </button>
        </div>
      </div>

      {/* Interactive Image Crop Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={() => {
            if (hasValidSelection) {
              void handleExport(false);
            }
          }}
          className="relative max-w-full max-h-full inline-flex items-center justify-center overflow-hidden rounded-xl border border-white/15 shadow-2xl cursor-crosshair touch-none"
        >
          <img
            src={frame.objectUrl}
            alt={t.composer.screenshot}
            draggable={false}
            className="block max-w-[calc(100vw-2.5rem)] max-h-[calc(100dvh-7.5rem)] w-auto h-auto object-contain pointer-events-none"
          />

          {/* Dimmed backdrop before any selection is started */}
          {!selection && (
            <div className="pointer-events-none absolute inset-0 bg-slate-950/35 transition-opacity" />
          )}

          {/* Selection Rectangle with Spotlight Mask */}
          {selection && (
            <div
              style={{
                left: `${selection.x * 100}%`,
                top: `${selection.y * 100}%`,
                width: `${selection.w * 100}%`,
                height: `${selection.h * 100}%`,
                boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.58)',
              }}
              className={`absolute border-2 border-teal-400 ${
                dragState?.mode === 'move' ? 'cursor-grabbing' : 'cursor-move'
              }`}
            >
              {/* Subtle corner ticks */}
              <span className="pointer-events-none absolute -top-1 -left-1 h-2.5 w-2.5 rounded-xs bg-white border border-teal-500" />
              <span className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 rounded-xs bg-white border border-teal-500" />
              <span className="pointer-events-none absolute -bottom-1 -left-1 h-2.5 w-2.5 rounded-xs bg-white border border-teal-500" />
              <span className="pointer-events-none absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-xs bg-white border border-teal-500" />

              {pixelRect && (
                <div className="pointer-events-none absolute left-1.5 top-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-[11px] font-mono tabular-nums text-white whitespace-nowrap">
                  {pixelRect.width} × {pixelRect.height}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
