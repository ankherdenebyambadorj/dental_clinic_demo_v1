/**
 * Flat pale-blue drawings in the style of the home hero (design site-2a), used where the clinic has
 * not uploaded its own photos yet. No raster pictures: they follow the light and dark theme colours.
 */
export type SceneKind = 'clinic' | 'chair' | 'care';

export function SceneArt({ kind }: { kind: SceneKind }) {
  return (
    <svg viewBox="0 0 240 200" className="s-scene" aria-hidden preserveAspectRatio="xMidYMid meet">
      <circle cx="58" cy="52" r="70" fill="var(--s-art-2)" opacity="0.55" />
      <circle cx="196" cy="168" r="44" fill="var(--s-art-2)" opacity="0.35" />
      <path d="M186 34l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="var(--s-accent)" opacity="0.35" />
      {kind === 'clinic' && <Clinic />}
      {kind === 'chair' && <Chair />}
      {kind === 'care' && <Care />}
    </svg>
  );
}

function Clinic() {
  return (
    <g>
      <rect
        x="62"
        y="70"
        width="116"
        height="96"
        rx="14"
        fill="var(--s-card)"
        stroke="var(--s-art-2)"
        strokeWidth="2"
      />
      <path
        d="M52 76l68-42 68 42"
        fill="none"
        stroke="var(--s-accent)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="104" y="118" width="32" height="48" rx="6" fill="var(--s-art-2)" />
      <rect x="76" y="88" width="22" height="20" rx="5" fill="var(--s-tint-2)" />
      <rect x="142" y="88" width="22" height="20" rx="5" fill="var(--s-tint-2)" />
      <path d="M120 84v18M111 93h18" stroke="var(--s-accent)" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

function Chair() {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M150 44v30h-26" stroke="var(--s-mu, #94a3b8)" strokeWidth="4" opacity="0.6" />
      <ellipse cx="118" cy="78" rx="16" ry="7" fill="var(--s-card)" stroke="var(--s-art-2)" strokeWidth="3" />
      <path d="M70 70c-6 22 0 48 16 60h66c10 0 14-12 6-18l-40-4" stroke="var(--s-accent)" strokeWidth="14" />
      <path d="M108 132v24M84 160h50" stroke="var(--s-art-2)" strokeWidth="8" />
    </g>
  );
}

function Care() {
  return (
    <g>
      <rect
        x="60"
        y="54"
        width="120"
        height="110"
        rx="16"
        fill="var(--s-card)"
        stroke="var(--s-art-2)"
        strokeWidth="2"
      />
      <rect x="60" y="54" width="120" height="26" rx="13" fill="var(--s-accent)" opacity="0.85" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <rect
            key={`${r}-${c}`}
            x={74 + c * 25}
            y={92 + r * 22}
            width="17"
            height="14"
            rx="4"
            fill={r === 1 && c === 2 ? 'var(--s-accent)' : 'var(--s-tint-2)'}
          />
        )),
      )}
      <circle cx="176" cy="150" r="20" fill="var(--s-ok, #16a34a)" />
      <path
        d="M167 150l6 6 12-12"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** A drawn smile for the before/after slider when no consented patient pictures are published. */
export function smileArt(state: 'before' | 'after'): string {
  const tooth = state === 'before' ? '#e9d9a8' : '#ffffff';
  const tilt = state === 'before' ? [-6, 4, -3, 5, -4, 3] : [0, 0, 0, 0, 0, 0];
  const teeth = tilt
    .map(
      (deg, i) =>
        `<rect x="${78 + i * 42}" y="${state === 'before' ? 118 + (i % 2) * 6 : 120}" width="36" height="58" rx="12" fill="${tooth}" stroke="#c9d6ec" stroke-width="2" transform="rotate(${deg} ${96 + i * 42} 150)"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e8f2fe"/><circle cx="90" cy="70" r="110" fill="#d6e6fb"/><path d="M60 150c40-70 240-70 280 0-40 80-240 80-280 0z" fill="#f1b4be"/><path d="M78 150c40-44 204-44 244 0-40 50-204 50-244 0z" fill="#b85c6e"/>${teeth}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Design page 5: a drawn street map with a pin, shown until the clinic sets a map embed. */
export function MapArt() {
  return (
    <svg viewBox="0 0 320 180" className="s-map-art" aria-hidden preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="180" fill="var(--s-tint-2)" />
      <g stroke="var(--s-card)" strokeLinecap="round" fill="none">
        <path d="M-10 128L330 40" strokeWidth="16" />
        <path d="M90 -10l40 200" strokeWidth="12" />
        <path d="M220 -10l-30 200" strokeWidth="10" />
        <path d="M-10 40l140 30" strokeWidth="8" />
      </g>
      <ellipse cx="268" cy="146" rx="40" ry="24" fill="#bfe6c8" opacity="0.8" />
      <circle cx="160" cy="84" r="22" fill="var(--s-accent)" opacity="0.16" />
      <path d="M160 58c-11 0-19 8-19 18 0 14 19 30 19 30s19-16 19-30c0-10-8-18-19-18z" fill="var(--s-accent)" />
      <circle cx="160" cy="76" r="6" fill="#fff" />
    </svg>
  );
}
