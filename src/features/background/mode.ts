/** Served from public/media on the current origin (normal HTTP caching, never the service worker). */
export const BG_VIDEO = '/media/bg-loop.mp4';
/** 720p, low bitrate: for screens narrower than 768px. */
export const BG_VIDEO_SMALL = '/media/bg-loop-720.mp4';
export const BG_POSTER = '/media/bg-poster.jpg';
export const NARROW_QUERY = '(max-width: 767px)';
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export type BackgroundMode = { kind: 'video'; src: string; poster: string } | { kind: 'poster'; poster: string };

/** The moving video only when the user allows motion on a capable device; otherwise the still poster. */
export function backgroundMode(input: {
  moving: boolean;
  reducedMotion: boolean;
  narrow: boolean;
  lowEnd?: boolean;
}): BackgroundMode {
  if (!input.moving || input.reducedMotion || input.lowEnd) return { kind: 'poster', poster: BG_POSTER };
  return { kind: 'video', src: input.narrow ? BG_VIDEO_SMALL : BG_VIDEO, poster: BG_POSTER };
}
