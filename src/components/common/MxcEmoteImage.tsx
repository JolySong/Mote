import React, { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { useSession } from '../../store/chatStore';
import { useAuthenticatedMedia } from '../../hooks/useAuthenticatedMedia';

interface MxcEmoteImageProps {
  mxcUrl: string;
  alt: string;
  title?: string;
  className?: string;
  inline?: boolean;
  thumbnailSize?: number;
}

/**
 * Renders a Matrix `mxc://` custom emote or sticker using authenticated media fetch,
 * with a clean fallback if offline or unavailable (never shows a broken image frame).
 */
export const MxcEmoteImage: React.FC<MxcEmoteImageProps> = React.memo(
  ({ mxcUrl, alt, title, className = '', inline = false, thumbnailSize }) => {
    const session = useSession();
    const [imgError, setImgError] = useState(false);

    const { url, loading, error } = useAuthenticatedMedia(session, mxcUrl, {
      thumbnail: thumbnailSize
        ? { width: thumbnailSize, height: thumbnailSize, method: 'scale' }
        : undefined,
    });

    if (!url || error || imgError) {
      if (inline) {
        return (
          <span
            title={title || alt}
            className="inline-block font-mono text-[0.88em] text-slate-600 dark:text-slate-300"
          >
            {alt}
          </span>
        );
      }

      return (
        <span
          title={title || alt}
          className={`inline-flex items-center justify-center rounded-lg bg-slate-200/70 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 ${
            loading ? 'animate-pulse' : ''
          } ${className}`}
        >
          {!loading && <ImageIcon className="h-4 w-4" aria-hidden="true" />}
        </span>
      );
    }

    return (
      <img
        src={url}
        alt={alt}
        title={title || alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={
          inline
            ? `inline-block shrink-0 object-contain align-[-0.24em] select-text ${className}`
            : `object-contain select-none ${className}`
        }
      />
    );
  },
);

MxcEmoteImage.displayName = 'MxcEmoteImage';
