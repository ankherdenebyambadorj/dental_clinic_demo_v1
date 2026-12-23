export const BOOK_URL = '/book';

export type SitePage = 'home' | 'about' | 'services' | 'doctors' | 'pricing' | 'results' | 'contact' | 'faq' | 'blog';

/** `top`: shown in the top bar on wide screens (in NAV order); the others are in the menu and the footer. */
export const SITE_PAGES: { id: SitePage; path: string; label: string; top: boolean }[] = [
  { id: 'home', path: '/', label: 'Нүүр', top: false },
  { id: 'about', path: '/about', label: 'Бидний тухай', top: true },
  { id: 'services', path: '/services', label: 'Үйлчилгээ', top: true },
  { id: 'doctors', path: '/dentists', label: 'Эмч нар', top: true },
  { id: 'pricing', path: '/pricing', label: 'Үнэ', top: true },
  { id: 'results', path: '/results', label: 'Үр дүн', top: false },
  { id: 'contact', path: '/contact', label: 'Холбоо барих', top: true },
  { id: 'faq', path: '/faq', label: 'Түгээмэл асуулт', top: false },
  { id: 'blog', path: '/blog', label: 'Блог', top: false },
];

/** Top bar order from the design: Үйлчилгээ, Эмч нар, Үнэ, Бидний тухай, Холбоо барих. */
export const NAV: SitePage[] = ['services', 'doctors', 'pricing', 'about', 'contact'];

export type SiteRoute = { page: SitePage; slug?: string; id?: string } | { page: 'not-found' };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * The website page a path opens; a trailing slash is ignored. /blog/<slug> opens one article,
 * /services/<id> one service and /dentists/<id> one doctor.
 */
export function routeOf(path: string): SiteRoute {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const article = /^\/blog\/([^/]+)$/.exec(clean);
  if (article) return SLUG.test(article[1]) ? { page: 'blog', slug: article[1] } : { page: 'not-found' };
  const detail = /^\/(services|dentists)\/([^/]+)$/.exec(clean);
  if (detail) {
    if (!ID.test(detail[2])) return { page: 'not-found' };
    return { page: detail[1] === 'services' ? 'services' : 'doctors', id: detail[2] };
  }
  const page = SITE_PAGES.find((p) => p.path === clean)?.id;
  return page ? { page } : { page: 'not-found' };
}

export function pageOf(path: string): SitePage | 'not-found' {
  return routeOf(path).page;
}

const DAYS = [
  ['mon', 'Даваа', 'Mon'],
  ['tue', 'Мягмар', 'Tue'],
  ['wed', 'Лхагва', 'Wed'],
  ['thu', 'Пүрэв', 'Thu'],
  ['fri', 'Баасан', 'Fri'],
  ['sat', 'Бямба', 'Sat'],
  ['sun', 'Ням', 'Sun'],
] as const;

type Hours = Partial<Record<string, readonly [string, string]>>;

/** Clinic hours from settings; the first branch's hours when the clinic has none set. */
export function clinicHours(clinic: { hours: Hours; branches: { hours: Hours }[] }): Hours {
  if (Object.keys(clinic.hours).length > 0) return clinic.hours;
  return clinic.branches[0]?.hours ?? {};
}

/** Opening hours as rows: days in a row with the same hours are joined; closed days come last. */
export function hoursRows(hours: Hours, lang: 'mn' | 'en' = 'mn'): { days: string; time: string | null }[] {
  const name = (d: (typeof DAYS)[number]) => (lang === 'en' ? d[2] : d[1]);
  if (!DAYS.some(([key]) => hours[key])) return [];
  const rows: { days: string; time: string | null }[] = [];
  let i = 0;
  while (i < DAYS.length) {
    const range = hours[DAYS[i][0]];
    if (!range) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < DAYS.length && sameRange(hours[DAYS[j + 1][0]], range)) j += 1;
    rows.push({ days: i === j ? name(DAYS[i]) : `${name(DAYS[i])}–${name(DAYS[j])}`, time: `${range[0]}–${range[1]}` });
    i = j + 1;
  }
  const closed = DAYS.filter(([key]) => !hours[key]).map(name);
  if (closed.length > 0) rows.push({ days: closed.join(', '), time: null });
  return rows;
}

/** Opening hours as short lines, e.g. "Даваа–Баасан 09:00–18:00", "Ням амарна". */
export function hoursLines(hours: Hours, lang: 'mn' | 'en' = 'mn'): string[] {
  return hoursRows(hours, lang).map((r) =>
    r.time ? `${r.days} ${r.time}` : lang === 'en' ? `${r.days}: closed` : `${r.days} амарна`,
  );
}

const WEEKDAY_KEYS: Record<string, string> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

/** Whether the clinic is open at `now` by its weekly hours, in clinic time (Asia/Ulaanbaatar). */
export function isOpenAt(hours: Hours, now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ulaanbaatar',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const range = hours[WEEKDAY_KEYS[get('weekday')] ?? ''];
  if (!range) return false;
  const time = `${get('hour')}:${get('minute')}`;
  return time >= range[0] && time < range[1];
}

function sameRange(a: readonly [string, string] | undefined, b: readonly [string, string]): boolean {
  return a !== undefined && a[0] === b[0] && a[1] === b[1];
}
