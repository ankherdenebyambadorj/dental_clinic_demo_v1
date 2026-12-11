/** Display formats: 2026.12.05, 14:30 (24-hour) and 150,000₮, always in Asia/Ulaanbaatar. */
const TIME_ZONE = 'Asia/Ulaanbaatar';

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

function partsOf(value: string | Date) {
  return Object.fromEntries(parts.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
}

/** YYYY-MM-DD in the clinic time zone. */
export function localDate(value: string | Date): string {
  const p = partsOf(value);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatDate(value: string | Date): string {
  return localDate(value).replaceAll('-', '.');
}

export function formatTime(value: string | Date): string {
  const p = partsOf(value);
  return `${p.hour}:${p.minute}`;
}

export function formatDateTime(value: string | Date): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}

export function formatMoney(amount: number): string {
  return `${Math.trunc(amount).toLocaleString('en-US')}₮`;
}

const WEEKDAYS: Record<string, string> = {
  Mon: 'Даваа',
  Tue: 'Мягмар',
  Wed: 'Лхагва',
  Thu: 'Пүрэв',
  Fri: 'Баасан',
  Sat: 'Бямба',
  Sun: 'Ням',
};
const WEEKDAY_KEYS: Record<string, string> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

/** Noon of a clinic date is the same day in every time zone offset we care about. */
const noonOf = (date: string) => new Date(`${date}T04:00:00Z`);

export function weekdayLabel(date: string): string {
  return WEEKDAYS[partsOf(noonOf(date)).weekday] ?? '';
}

/** The next `days` clinic dates the branch is open (never Sunday), starting today. */
export function openDates(now: Date, days: number, hours: Record<string, unknown>): string[] {
  const result: string[] = [];
  const start = noonOf(localDate(now)).getTime();
  for (let i = 0; i < days; i++) {
    const date = localDate(new Date(start + i * 86_400_000));
    const key = WEEKDAY_KEYS[partsOf(noonOf(date)).weekday];
    if (key !== 'sun' && hours[key]) result.push(date);
  }
  return result;
}
