import { useEffect, useRef, type RefObject } from 'react';

/**
 * Closes an open popup on Esc and, when `box` is given, on a press anywhere outside it. Every menu,
 * panel and sheet uses this, so they all close the same way.
 */
export function useDismiss(open: boolean, close: () => void, box?: RefObject<HTMLElement | null>): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') latest.current();
    };
    const onDown = (e: PointerEvent) => {
      const el = box?.current;
      if (el && !el.contains(e.target as Node)) latest.current();
    };
    document.addEventListener('keydown', onKey);
    if (box) document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, box]);
}
