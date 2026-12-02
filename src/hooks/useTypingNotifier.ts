import { useCallback, useEffect, useRef } from 'react';
import type { MatrixSession } from '../types';
import { sendTypingNotification } from '../api/matrix';

export function useTypingNotifier(session: MatrixSession | null, roomId: string | null) {
  const lastSentAtRef = useRef<number>(0);
  const stopTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef<boolean>(false);

  const stopTyping = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (isTypingRef.current && session && roomId) {
      isTypingRef.current = false;
      void sendTypingNotification(session, roomId, false).catch(() => {});
    }
  }, [session, roomId]);

  const notifyTyping = useCallback(() => {
    if (!session || !roomId) return;
    const now = Date.now();
    if (!isTypingRef.current || now - lastSentAtRef.current > 12000) {
      isTypingRef.current = true;
      lastSentAtRef.current = now;
      void sendTypingNotification(session, roomId, true, 20000).catch(() => {});
    }
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
    }
    stopTimerRef.current = window.setTimeout(() => {
      stopTyping();
    }, 4500);
  }, [session, roomId, stopTyping]);

  useEffect(() => {
    return () => {
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
      }
    };
  }, [roomId]);

  return { notifyTyping, stopTyping };
}
