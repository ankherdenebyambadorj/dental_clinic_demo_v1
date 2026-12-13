export type SitePage = 'home' | 'about' | 'services' | 'doctors' | 'pricing' | 'results' | 'contact';

export const SITE_PAGES: { id: SitePage; path: string; label: string }[] = [
  { id: 'home', path: '/', label: 'Нүүр' },
  { id: 'about', path: '/about', label: 'Бидний тухай' },
  { id: 'services', path: '/services', label: 'Үйлчилгээ' },
  { id: 'doctors', path: '/dentists', label: 'Эмч нар' },
  { id: 'pricing', path: '/pricing', label: 'Үнэ' },
  { id: 'results', path: '/results', label: 'Үр дүн' },
  { id: 'contact', path: '/contact', label: 'Холбоо барих' },
];

/** The website page a path opens; a trailing slash is ignored. */
export function pageOf(path: string): SitePage | 'not-found' {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  return SITE_PAGES.find((p) => p.path === clean)?.id ?? 'not-found';
}

const DAYS = [
  ['mon', 'Даваа'],
  ['tue', 'Мягмар'],
  ['wed', 'Лхагва'],
  ['thu', 'Пүрэв'],
  ['fri', 'Баасан'],
  ['sat', 'Бямба'],
  ['sun', 'Ням'],
] as const;

type Hours = Partial<Record<string, readonly [string, string]>>;

/** Clinic hours from settings; the first branch's hours when the clinic has none set. */
export function clinicHours(clinic: { hours: Hours; branches: { hours: Hours }[] }): Hours {
  if (Object.keys(clinic.hours).length > 0) return clinic.hours;
  return clinic.branches[0]?.hours ?? {};
}

/** Opening hours as short lines: days in a row with the same hours are joined. */
export function hoursLines(hours: Hours): string[] {
  const open = DAYS.filter(([key]) => hours[key]);
  if (open.length === 0) return [];
  const lines: string[] = [];
  let i = 0;
  while (i < DAYS.length) {
    const range = hours[DAYS[i][0]];
    if (!range) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < DAYS.length && sameRange(hours[DAYS[j + 1][0]], range)) j += 1;
    const days = i === j ? DAYS[i][1] : `${DAYS[i][1]}–${DAYS[j][1]}`;
    lines.push(`${days} ${range[0]}–${range[1]}`);
    i = j + 1;
  }
  const closed = DAYS.filter(([key]) => !hours[key]).map(([, name]) => name);
  if (closed.length > 0) lines.push(`${closed.join(', ')} амарна`);
  return lines;
}

function sameRange(a: readonly [string, string] | undefined, b: readonly [string, string]): boolean {
  return a !== undefined && a[0] === b[0] && a[1] === b[1];
}
