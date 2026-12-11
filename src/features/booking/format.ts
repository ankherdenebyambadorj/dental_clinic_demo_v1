const TIME_ZONE = 'Asia/Ulaanbaatar';
const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const WEEKDAY_NAMES = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

export type Hours = Partial<Record<string, [string, string]>>;

/** The same limits as the server. */
export function validateName(value: string): string | null {
  return value.trim().length >= 2 ? null : 'Нэр хамгийн багадаа 2 тэмдэгт байна. Нэрээ бүтэн бичнэ үү.';
}

export function validatePhone(value: string): string | null {
  return /^[0-9]{8}$/.test(value.trim()) ? null : 'Утасны дугаар яг 8 оронтой тоо байна. Дахин оруулна уу.';
}

/** Today's date (YYYY-MM-DD) in the clinic time zone. */
export function clinicToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

const toUtcDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

function weekdayIndex(date: string): number {
  return toUtcDay(date).getUTCDay();
}

/** The next `count` days the branch is open, from `today`. Sunday is always closed. */
export function upcomingDates(today: string, hours: Hours, count = 14, maxDays = 60): string[] {
  const result: string[] = [];
  const start = toUtcDay(today);
  for (let i = 0; i < maxDays && result.length < count; i++) {
    const date = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    if (isOpenOn(hours, date)) result.push(date);
  }
  return result;
}

export function isOpenOn(hours: Hours, date: string): boolean {
  const key = WEEKDAY_KEYS[weekdayIndex(date)];
  return key !== 'sun' && Boolean(hours[key]);
}

export const formatDate = (date: string) => date.replaceAll('-', '.');
export const weekdayName = (date: string) => WEEKDAY_NAMES[weekdayIndex(date)];
export const formatMoney = (amount: number) => `${amount.toLocaleString('en-US')}₮`;

/** Done screen: the branch phone, else the clinic phone, else no number. */
export function donePhoneText(branchPhone: string | null, clinicPhone: string | null): string {
  const phone = branchPhone || clinicPhone;
  return phone ? `Ресепшн ${phone} дугаарт залгаж баталгаажуулна.` : 'Ресепшн тантай холбогдож баталгаажуулна.';
}
