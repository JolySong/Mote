export interface CapturedScreenFrame {
  objectUrl: string;
  width: number;
  height: number;
}

export interface PixelCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ScreenCaptureResult =
  | { status: 'captured'; frame: CapturedScreenFrame }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'policy-blocked' }
  | { status: 'error'; message: string };

export function isScreenCaptureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function'
  );
}

function waitAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function formatTimestampForFilename(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
}

export async function captureScreenFrame(): Promise<ScreenCaptureResult> {
  if (!isScreenCaptureSupported()) {
    return { status: 'unsupported' };
  }

  const startedAt = performance.now();
  let stream: MediaStream | null = null;

  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 30 },
      },
      audio: false,
    });
  } catch (err) {
    const elapsed = performance.now() - startedAt;
    const domErr = err as { name?: string; message?: string };
    const name = domErr?.name || '';
    const msg = (domErr?.message || '').toLowerCase();

    if (
      msg.includes('permissions policy') ||
      msg.includes('disallowed') ||
      msg.includes('display-capture')
    ) {
      return { status: 'policy-blocked' };
    }

    // Immediate NotAllowedError (< 220ms) inside an iframe typically indicates display-capture policy block
    if (name === 'NotAllowedError' && elapsed < 220 && window.self !== window.top) {
      return { status: 'policy-blocked' };
    }

    if (name === 'AbortError' || name === 'NotAllowedError') {
      return { status: 'cancelled' };
    }

    return {
      status: 'error',
      message: domErr?.message || 'Screen capture failed',
    };
  }

  try {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
        reject(new Error('Failed to load captured video stream'));
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
    });

    await video.play();
    // Wait two frames + short settle so macOS/Windows compositor paints the first non-black frame
    await waitAnimationFrame();
    await waitAnimationFrame();
    await new Promise((resolve) => window.setTimeout(resolve, 120));

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      return { status: 'error', message: 'Captured frame has zero dimensions' };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { status: 'error', message: 'Canvas 2D context unavailable' };
    }
    ctx.drawImage(video, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/png');
    });
    if (!blob) {
      return { status: 'error', message: 'Failed to encode screenshot' };
    }

    return {
      status: 'captured',
      frame: {
        objectUrl: URL.createObjectURL(blob),
        width,
        height,
      },
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Screen capture failed',
    };
  } finally {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
}

export async function cropImageToPngFile(
  sourceUrl: string,
  cropRect?: PixelCropRect,
): Promise<File> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode screenshot image'));
    el.src = sourceUrl;
  });

  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;

  const sx = cropRect ? Math.max(0, Math.min(Math.round(cropRect.x), naturalW - 1)) : 0;
  const sy = cropRect ? Math.max(0, Math.min(Math.round(cropRect.y), naturalH - 1)) : 0;
  const sw = cropRect
    ? Math.max(1, Math.min(Math.round(cropRect.width), naturalW - sx))
    : naturalW;
  const sh = cropRect
    ? Math.max(1, Math.min(Math.round(cropRect.height), naturalH - sy))
    : naturalH;

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/png');
  });
  if (!blob) {
    throw new Error('Failed to export cropped screenshot');
  }

  const filename = `screenshot-${formatTimestampForFilename(new Date())}.png`;
  return new File([blob], filename, { type: 'image/png' });
}
