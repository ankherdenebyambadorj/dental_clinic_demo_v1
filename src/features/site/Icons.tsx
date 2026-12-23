/** Line icons from the «Хувилбар 2» site design. Decorative: screen readers skip them. */
const PATHS = {
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.4-4.4',
  sparkle:
    'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2.2 2.2L15.5 10',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  tooth: 'M6 5c2-1 5-1 6 1 1-2 4-2 6-1 1 5-1 10-2 14-1 1-2-3-4-3s-3 4-4 3C7 15 5 10 6 5z',
  braces: 'M4 12h16M7 9h3v6H7zM14 9h3v6h-3z',
  plus: 'M12 5v14M5 12h14',
  calendar:
    'M6.5 5.5h11a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8.5a3 3 0 0 1 3-3zM3.5 10h17M8.5 3.5v4M15.5 3.5v4',
  check: 'M5 12.5l4.2 4.2L19 7',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  phone:
    'M6.6 3.5h2.6l1.4 4-2 1.4a11 11 0 0 0 6.5 6.5l1.4-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16 16 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z',
  pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4',
  out: 'M14 4.5h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5M12 8h.01',
  image:
    'M5.5 5h13a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 17.5M15 9.5h.01',
  xray: 'M6.5 4h11a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 15c1.4-5 2.6-5 4-2s2.6 1 4-4',
  wallet: 'M4 7.5h14.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2H16M16 13.5h1.5',
  pencil: 'M15.5 4.5l4 4L9 19H5v-4z',
  right: 'M5 12h14M13 6l6 6-6 6',
  chevron: 'M9 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  down: 'M6 9l6 6 6-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  family:
    'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM16.5 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2.5 20c.6-3.5 2.8-5.5 5.5-5.5s4.9 2 5.5 5.5M14 15c3 0 5 1.6 5.5 5',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`s-i ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Pale blue rounded square with an icon. */
export function IconBox({ name, size = 'md' }: { name: IconName; size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'sm' ? 's-ico s-ico-sm' : size === 'lg' ? 's-ico s-ico-lg' : 's-ico';
  return (
    <span className={cls} aria-hidden>
      <Icon name={name} size={size === 'sm' ? 18 : size === 'lg' ? 28 : 22} />
    </span>
  );
}

const SERVICE_ICONS: IconName[] = ['plus', 'sparkle', 'shield', 'clock', 'sun', 'tooth', 'list'];

/** A steady icon per service: by a word in the name, else by its place in the list. */
export function serviceIcon(name: string, index: number): IconName {
  const n = name.toLowerCase();
  if (n.includes('үзлэг') || n.includes('зөвлөгөө')) return 'plus';
  if (n.includes('цэвэрлэ')) return 'sparkle';
  if (n.includes('ломбо')) return 'shield';
  if (n.includes('суваг')) return 'clock';
  if (n.includes('цайруул')) return 'sun';
  if (n.includes('имплант') || n.includes('суулгац')) return 'tooth';
  if (n.includes('гажиг') || n.includes('аппарат')) return 'braces';
  if (n.includes('рентген')) return 'xray';
  return SERVICE_ICONS[index % SERVICE_ICONS.length];
}
