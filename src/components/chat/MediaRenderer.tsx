import React, { useState } from 'react';
import {
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  ShieldAlert,
} from 'lucide-react';
import type { ChatMessage } from '../../types';
import { useOpenLightbox, useSession } from '../../store/chatStore';
import { useAuthenticatedMedia } from '../../hooks/useAuthenticatedMedia';
import { formatFileSize, useI18n } from '../../i18n';
import { EmojiText } from '../common/UnifiedEmoji';

interface MediaRendererProps {
  message: ChatMessage;
}

const MediaRendererBase: React.FC<MediaRendererProps> = ({ message }) => {
  const session = useSession();
  const openLightbox = useOpenLightbox();
  const { t } = useI18n();
  const [imgBroken, setImgBroken] = useState(false);

  const isEncrypted = message.type === 'encrypted';
  const isImage = message.msgtype === 'm.image';
  const isSticker = message.msgtype === 'm.sticker';
  const isVideo = message.msgtype === 'm.video';
  const isAudio = message.msgtype === 'm.audio';
  const isFile = message.msgtype === 'm.file';

  const { url, loading, error } = useAuthenticatedMedia(
    session,
    isEncrypted ? undefined : message.mxcUrl,
    {
      fallbackUrl: message.localPreviewUrl,
      encryptedFile: isEncrypted ? undefined : message.encryptedFile,
      mimeType: message.mediaInfo?.mimetype,
    },
  );

  if (isEncrypted) {
    return (
      <div className="rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.chat.encryptedFallbackTitle}</span>
        </div>
        <p className="text-xs text-amber-800/90 dark:text-amber-200/85 leading-relaxed">
          {t.chat.encryptedFallbackDesc}
        </p>
        <div className="pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-amber-800/75 dark:text-amber-300/70">
          <span>
            {t.chat.encryptedAlgorithmLabel}: {message.encryptionAlgorithm || 'm.megolm.v1.aes-sha2'}
          </span>
          {message.encryptionDeviceId && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {t.chat.encryptedDeviceLabel}: {message.encryptionDeviceId}
              </span>
            </>
          )}
        </div>
      </div>
    );
  }

  const filename = message.filename || message.body || 'attachment';
  const hasCaption = Boolean(
    message.filename && message.body && message.body.trim() !== message.filename.trim(),
  );
  const uploading = message.status === 'uploading';
  const uploadPct = message.uploadProgress ?? 0;

  if (isSticker) {
    return (
      <div className="relative inline-block max-w-[180px] sm:max-w-[200px]">
        {loading && !url ? (
          <div className="h-32 w-32 rounded-2xl bg-slate-200/60 dark:bg-slate-800/70 animate-pulse flex items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-hidden="true" />
          </div>
        ) : url && !error && !imgBroken ? (
          <button
            type="button"
            onClick={() =>
              openLightbox({
                src: url,
                alt: message.body || filename,
                filename,
                size: message.mediaInfo?.size,
                width: message.mediaInfo?.w,
                height: message.mediaInfo?.h,
                downloadUrl: url,
              })
            }
            className="block text-left focus-visible:outline-2 focus-visible:outline-teal-600 cursor-zoom-in rounded-xl"
          >
            <img
              src={url}
              alt={message.body || filename}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="block max-h-44 max-w-[180px] sm:max-w-[200px] w-auto h-auto object-contain select-none"
            />
          </button>
        ) : (
          <div className="h-28 w-28 px-3 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 flex flex-col items-center justify-center gap-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            <ImageIcon className="h-5 w-5" aria-hidden="true" />
            <span className="truncate max-w-full">{message.body || t.media.mediaError}</span>
          </div>
        )}

        {uploading && (
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
            <div
              className="h-full bg-teal-500 transition-[width] duration-150"
              style={{ width: `${uploadPct}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  if (isImage) {
    return (
      <div className="space-y-2 min-w-0 max-w-full">
        <div className="relative inline-block max-w-[min(22rem,100%)] overflow-hidden rounded-xl">
          {loading && !url ? (
            <div className="h-44 w-full min-w-[min(220px,62vw)] sm:w-60 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>{t.media.loadingMedia}</span>
            </div>
          ) : url && !error && !imgBroken ? (
            <button
              type="button"
              onClick={() =>
                openLightbox({
                  src: url,
                  alt: filename,
                  filename,
                  size: message.mediaInfo?.size,
                  width: message.mediaInfo?.w,
                  height: message.mediaInfo?.h,
                  downloadUrl: url,
                })
              }
              className="block text-left focus-visible:outline-2 focus-visible:outline-teal-600 cursor-zoom-in rounded-xl overflow-hidden"
            >
              <img
                src={url}
                alt={hasCaption ? message.body : filename}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className="block max-h-80 max-w-full w-auto h-auto rounded-xl object-contain"
              />
            </button>
          ) : (
            <div className="h-36 w-full min-w-[min(220px,62vw)] sm:w-60 px-4 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 flex flex-col items-center justify-center gap-1.5 text-center text-xs text-slate-500 dark:text-slate-400">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
              <span>{t.media.mediaError}</span>
            </div>
          )}

          {uploading && (
            <div className="absolute inset-x-0 bottom-0 bg-slate-950/65 backdrop-blur-xs px-3 py-2 space-y-1">
              <div className="flex items-center justify-end text-[11px] font-mono tabular-nums text-white">
                <span>{uploadPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-teal-400 transition-[width] duration-150"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {hasCaption && (
          <p className="px-1 text-[length:var(--chat-font-size,14.5px)] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            <EmojiText text={message.body} />
          </p>
        )}
      </div>
    );
  }

  if (isVideo) {
    return (
      <div className="space-y-2 min-w-0 max-w-full">
        <div className="relative overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-slate-950 max-w-md">
          {loading && !url ? (
            <div className="h-44 w-full min-w-[min(240px,66vw)] sm:w-72 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>{t.media.loadingMedia}</span>
            </div>
          ) : url && !error ? (
            <video
              src={url}
              controls
              playsInline
              preload="metadata"
              className="max-h-72 w-full bg-black"
            >
              {t.media.videoUnsupported}
            </video>
          ) : (
            <div className="h-36 w-full min-w-[min(240px,66vw)] sm:w-72 px-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-300">
              <Film className="h-5 w-5" aria-hidden="true" />
              <span>{t.media.mediaError}</span>
            </div>
          )}

          {uploading && (
            <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-200">
                <span className="truncate">{filename}</span>
                <span>{uploadPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-teal-400 transition-[width] duration-150"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate">{filename}</span>
            {message.mediaInfo?.size ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums shrink-0">
                  {formatFileSize(message.mediaInfo.size)}
                </span>
              </>
            ) : null}
          </div>
          {url && (
            <a
              href={url}
              download={filename}
              className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 hover:underline shrink-0"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>{t.common.download}</span>
            </a>
          )}
        </div>

        {hasCaption && (
          <p className="text-[length:var(--chat-font-size,14.5px)] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            <EmojiText text={message.body} />
          </p>
        )}
      </div>
    );
  }

  if (isAudio) {
    return (
      <div className="space-y-2 w-full max-w-full min-w-[min(240px,65vw)] sm:min-w-[240px]">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <Music className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{filename}</span>
        </div>
        {url && !error ? (
          <audio src={url} controls className="w-full h-9" />
        ) : (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {loading ? t.media.loadingMedia : t.media.mediaError}
          </div>
        )}
      </div>
    );
  }

  if (isFile) {
    return (
      <div className="space-y-2 min-w-0 max-w-full">
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/60 p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3 w-full max-w-sm sm:min-w-[230px]">
          <div className="h-10 w-10 rounded-lg bg-teal-600/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300 flex items-center justify-center shrink-0">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {filename}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <span>{formatFileSize(message.mediaInfo?.size)}</span>
              {message.mediaInfo?.mimetype && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{message.mediaInfo.mimetype}</span>
                </>
              )}
            </div>
            {uploading && (
              <div className="pt-1 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-150"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            )}
          </div>
          {url && !uploading && (
            <a
              href={url}
              download={filename}
              aria-label={t.media.downloadFile}
              title={t.media.downloadFile}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>

        {hasCaption && (
          <p className="text-[length:var(--chat-font-size,14.5px)] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            <EmojiText text={message.body} />
          </p>
        )}
      </div>
    );
  }

  return null;
};

export const MediaRenderer = React.memo(MediaRendererBase);
