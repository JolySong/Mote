import React, { useEffect, useMemo, useState } from 'react';
import { useSession } from '../../store/chatStore';
import { useAuthenticatedMedia } from '../../hooks/useAuthenticatedMedia';

const AVATAR_TONES = [
  'bg-teal-600/15 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200',
  'bg-sky-600/15 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
  'bg-indigo-600/15 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200',
  'bg-amber-600/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
  'bg-rose-600/15 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200',
  'bg-emerald-600/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
];

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getInitials(label: string): string {
  const clean = label.replace(/^[@#!]/, '').trim();
  if (!clean) return '?';
  const parts = clean.split(/[\s._:-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

interface AvatarProps {
  id: string;
  label: string;
  mxcUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[10px] rounded-md',
  sm: 'h-8 w-8 text-xs rounded-lg',
  md: 'h-10 w-10 text-sm rounded-xl',
  lg: 'h-12 w-12 text-base rounded-xl',
  xl: 'h-16 w-16 text-lg rounded-2xl',
};

const THUMB_PX: Record<NonNullable<AvatarProps['size']>, number> = {
  xs: 40,
  sm: 64,
  md: 80,
  lg: 96,
  xl: 128,
};

const AvatarBase: React.FC<AvatarProps> = ({ id, label, mxcUrl, size = 'md' }) => {
  const session = useSession();
  const [imgFailed, setImgFailed] = useState(false);
  const px = THUMB_PX[size];

  const { url } = useAuthenticatedMedia(session, mxcUrl, {
    thumbnail: { width: px, height: px, method: 'crop' },
  });

  useEffect(() => {
    setImgFailed(false);
  }, [mxcUrl, url]);

  const toneClass = useMemo(
    () => AVATAR_TONES[hashSeed(id || label) % AVATAR_TONES.length],
    [id, label],
  );
  const initials = useMemo(() => getInitials(label), [label]);

  if (url && !imgFailed) {
    return (
      <img
        src={url}
        alt={label}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 object-cover border border-slate-200/80 dark:border-slate-700/80`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${toneClass} shrink-0 flex items-center justify-center font-semibold select-none border border-slate-200/60 dark:border-slate-700/60`}
    >
      {initials}
    </div>
  );
};

export const Avatar = React.memo(AvatarBase);
