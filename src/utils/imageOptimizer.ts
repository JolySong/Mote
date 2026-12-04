export interface OptimizedImageResult {
  file: File;
  width?: number;
  height?: number;
  compressed: boolean;
  thumbnail?: {
    file: File;
    width: number;
    height: number;
    mimetype: string;
    size: number;
  };
}

const MAX_COMPRESSED_EDGE = 2048;
const COMPRESS_SIZE_THRESHOLD = 450 * 1024; // 450 KB
const THUMB_MAX_EDGE = 360;

function isRasterCompressibleImage(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) return false;
  // Preserve animations & vector graphics untouched
  if (mime === 'image/gif' || mime === 'image/svg+xml') return false;
  return true;
}

function loadBitmap(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

function replaceExtension(filename: string, ext: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base}.${ext}`;
}

/**
 * Optimizes an image before upload (when compress=true) and always generates
 * a lightweight thumbnail for fast timeline rendering.
 */
export async function optimizeImageForUpload(
  file: File,
  options: { compress: boolean } = { compress: true },
): Promise<OptimizedImageResult> {
  if (!isRasterCompressibleImage(file)) {
    return { file, compressed: false };
  }

  try {
    const img = await loadBitmap(file);
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (!srcW || !srcH) {
      return { file, compressed: false };
    }

    let finalFile = file;
    let finalW = srcW;
    let finalH = srcH;
    let compressed = false;

    const maxEdge = Math.max(srcW, srcH);
    const shouldCompress =
      options.compress && (maxEdge > MAX_COMPRESSED_EDGE || file.size > COMPRESS_SIZE_THRESHOLD);

    if (shouldCompress) {
      const scale = maxEdge > MAX_COMPRESSED_EDGE ? MAX_COMPRESSED_EDGE / maxEdge : 1;
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Use WebP when supported (smaller + preserves alpha), fallback to JPEG
        let blob = await canvasToBlob(canvas, 'image/webp', 0.85);
        let targetMime = 'image/webp';
        let ext = 'webp';
        if (!blob || blob.type !== 'image/webp') {
          targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          ext = targetMime === 'image/png' ? 'png' : 'jpg';
          blob = await canvasToBlob(canvas, targetMime, 0.86);
        }

        if (blob && (blob.size < file.size * 0.94 || scale < 1)) {
          finalFile = new File([blob], replaceExtension(file.name, ext), {
            type: blob.type || targetMime,
            lastModified: file.lastModified,
          });
          finalW = targetW;
          finalH = targetH;
          compressed = true;
        }
      }
    }

    // Generate lightweight thumbnail (only if source is larger than thumbnail bounds)
    let thumbnail: OptimizedImageResult['thumbnail'];
    if (Math.max(finalW, finalH) > THUMB_MAX_EDGE) {
      const thumbScale = THUMB_MAX_EDGE / Math.max(srcW, srcH);
      const thumbW = Math.max(1, Math.round(srcW * thumbScale));
      const thumbH = Math.max(1, Math.round(srcH * thumbScale));
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbW;
      thumbCanvas.height = thumbH;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) {
        tCtx.imageSmoothingEnabled = true;
        tCtx.imageSmoothingQuality = 'medium';
        tCtx.drawImage(img, 0, 0, thumbW, thumbH);

        let thumbBlob = await canvasToBlob(thumbCanvas, 'image/webp', 0.76);
        let thumbMime = 'image/webp';
        if (!thumbBlob || thumbBlob.type !== 'image/webp') {
          thumbMime = 'image/jpeg';
          thumbBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.78);
        }
        if (thumbBlob) {
          const thumbFile = new File([thumbBlob], `thumb_${replaceExtension(file.name, thumbMime === 'image/webp' ? 'webp' : 'jpg')}`, {
            type: thumbBlob.type || thumbMime,
          });
          thumbnail = {
            file: thumbFile,
            width: thumbW,
            height: thumbH,
            mimetype: thumbFile.type,
            size: thumbFile.size,
          };
        }
      }
    }

    return {
      file: finalFile,
      width: finalW,
      height: finalH,
      compressed,
      thumbnail,
    };
  } catch {
    return { file, compressed: false };
  }
}
