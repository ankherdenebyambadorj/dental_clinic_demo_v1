/** The glossy tooth on a soft disc from the design, drawn in SVG so it follows the theme. */
export function ToothArt({ leaf = true, size = 340 }: { leaf?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 340 340" width={size} height={size} aria-hidden style={{ maxWidth: '100%', height: 'auto' }}>
      <defs>
        <radialGradient id="s-disc" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="var(--s-art-2)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--s-art-2)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="s-enamel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="var(--s-art-1)" />
          <stop offset="100%" stopColor="#b9cdf0" />
        </linearGradient>
      </defs>
      <circle cx="170" cy="160" r="150" fill="url(#s-disc)" />
      <circle cx="170" cy="160" r="118" fill="none" stroke="var(--s-art-2)" strokeWidth="1.5" strokeDasharray="4 6" />
      <ellipse cx="170" cy="286" rx="112" ry="18" fill="var(--s-art-2)" opacity="0.55" />
      <path
        d="M118 72c19 0 30 9 52 9s33-9 52-9c27 0 41 22 41 50 0 34-16 52-23 84-5 24-10 46-24 46-16 0-16-46-46-46s-30 46-46 46c-14 0-19-22-24-46-7-32-23-50-23-84 0-28 14-50 41-50z"
        fill="url(#s-enamel)"
        stroke="#9fb9e6"
        strokeWidth="2"
      />
      <path
        d="M128 98c-8 10-10 28-6 44"
        fill="none"
        stroke="#ffffff"
        strokeWidth="9"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path d="M140 128v40" stroke="#a5b4fc" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
      {leaf && (
        <g transform="translate(58 150) rotate(-28)">
          <path d="M0 120C18 80 30 40 42 0" fill="none" stroke="#3f9e5a" strokeWidth="4" strokeLinecap="round" />
          <path d="M14 82c-22-6-34 4-36 12 18 6 30 0 36-12z" fill="#4caf6a" />
          <path d="M24 56c22-10 36-2 38 6-18 10-32 4-38-6z" fill="#5cbf78" />
          <path d="M32 30c-20-8-32 0-34 8 16 8 28 2 34-8z" fill="#4caf6a" />
        </g>
      )}
    </svg>
  );
}
