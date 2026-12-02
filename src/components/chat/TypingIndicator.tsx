import React from 'react';
import type { ChatRoom } from '../../types';
import { formatMatrixLocalpart } from '../../api/matrix';
import { interpolate, useI18n } from '../../i18n';

interface TypingIndicatorProps {
  room: ChatRoom;
}

export const TypingIndicator: React.FC<TypingIndicatorProps> = ({ room }) => {
  const { t } = useI18n();
  const ids = room.typingUserIds;

  if (ids.length === 0) {
    return <div className="h-5" aria-hidden="true" />;
  }

  const names = ids.map((id) => room.members[id]?.displayName || formatMatrixLocalpart(id));
  let text: string;
  if (names.length === 1) {
    text = interpolate(t.chat.typingSingle, { name: names[0] });
  } else if (names.length === 2) {
    text = interpolate(t.chat.typingTwo, { name1: names[0], name2: names[1] });
  } else {
    text = interpolate(t.chat.typingMany, {
      name1: names[0],
      name2: names[1],
      count: names.length - 2,
    });
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="h-5 px-4 sm:px-6 lg:px-8 flex items-center text-xs text-slate-500 dark:text-slate-400"
    >
      <div className="max-w-4xl mx-auto w-full truncate">{text}</div>
    </div>
  );
};
