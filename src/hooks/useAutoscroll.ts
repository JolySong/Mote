import { useCallback, useEffect, useRef, useState } from 'react';

export function useAutoscroll(roomId: string | null, messageCount: number) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const prevRoomRef = useRef<string | null>(null);
  const prevCountRef = useRef<number>(0);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    setIsNearBottom(true);
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsNearBottom(distanceFromBottom < 120);
  }, []);

  // Instantly jump to bottom on room change; smoothly follow when near bottom on new messages
  useEffect(() => {
    const roomChanged = prevRoomRef.current !== roomId;
    const grew = messageCount > prevCountRef.current;
    prevRoomRef.current = roomId;
    prevCountRef.current = messageCount;

    if (roomChanged) {
      requestAnimationFrame(() => scrollToBottom(false));
    } else if (grew && isNearBottom) {
      requestAnimationFrame(() => scrollToBottom(true));
    }
  }, [roomId, messageCount, isNearBottom, scrollToBottom]);

  return {
    containerRef,
    isNearBottom,
    handleScroll,
    scrollToBottom,
  };
}
