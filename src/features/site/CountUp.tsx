import { useEffect, useRef, useState } from 'react';

/**
 * 7. Count-up: a number runs from 0 to its value once, when the visitor scrolls it into view.
 * The real value is in the page from the start and stays there for reduced motion and cheap phones.
 */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    const still =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === '1';
    if (still || !('IntersectionObserver' in window)) return;
    let frame = 0;
    const run = () => {
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / ms);
        setShown(Math.round(value * (1 - (1 - k) ** 3)));
        if (k < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const startY = window.scrollY;
    const inView = el.getBoundingClientRect().top < window.innerHeight;
    const observer = new IntersectionObserver(([entry]) => {
      // A viewport resized to the whole page (print, full-page captures) is not a scroll: skip it.
      if (!entry?.isIntersecting || (!inView && window.scrollY === startY)) return;
      observer.disconnect();
      run();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, ms]);

  return (
    <span ref={ref} data-count={value}>
      {shown}
    </span>
  );
}
