import React, { useState } from 'react';

export const APP_ICON_URL = '/src/assets/images/continuwuity_app_icon_1796207573000.jpg';

interface BrandIconProps {
  size?: 'sm' | 'md';
}

export const BrandIcon: React.FC<BrandIconProps> = ({ size = 'sm' }) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'md' ? 'h-9 w-9 rounded-xl' : 'h-7 w-7 rounded-lg';

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className={`${dim} shrink-0 bg-[#0F292E] text-teal-300 border border-teal-500/25 flex items-center justify-center font-display text-xs font-bold select-none`}
      >
        CW
      </div>
    );
  }

  return (
    <img
      src={APP_ICON_URL}
      alt="Continuwuity"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} shrink-0 object-cover border border-slate-200/80 dark:border-slate-700/80`}
    />
  );
};
