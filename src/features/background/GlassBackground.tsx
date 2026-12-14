import { useEffect, useRef, useSyncExternalStore } from 'react';
import { backgroundMode, NARROW_QUERY, REDUCED_MOTION_QUERY } from './mode';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/**
 * Full-screen fixed background behind every app: the looping video, or the poster image
 * when motion is reduced or the "moving background" setting is off. Paused while the tab is hidden.
 */
export function GlassBackground({ moving }: { moving: boolean }) {
  const reducedMotion = useMedia(REDUCED_MOTION_QUERY);
  const narrow = useMedia(NARROW_QUERY);
  const lowEnd = document.documentElement.dataset.lite === '1';
  const mode = backgroundMode({ moving, reducedMotion, narrow, lowEnd });
  const video = useRef<HTMLVideoElement>(null);
  const src = mode.kind === 'video' ? mode.src : null;

  useEffect(() => {
    const el = video.current;
    if (!el || !src) return;
    // Autoplay can be refused (power saving); the poster then stays, which is fine.
    const play = () => void el.play().catch(() => undefined);
    const onVisibility = () => (document.hidden ? el.pause() : play());
    if (!document.hidden) play();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [src]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-mist" data-testid="glass-bg">
      {mode.kind === 'video' ? (
        <video
          ref={video}
          key={mode.src}
          src={mode.src}
          poster={mode.poster}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          tabIndex={-1}
          data-testid="bg-video"
          className="h-full w-full object-cover"
          style={{ objectPosition: '50% 45%' }}
        />
      ) : (
        <img src={mode.poster} alt="" data-testid="bg-poster" className="h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(120%_105%_at_50%_45%,transparent_66%,rgb(17_45_78/0.12))]" />
    </div>
  );
}
