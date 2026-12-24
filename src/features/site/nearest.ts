import { addDays, date, isoDay, time } from '../../lib/format';
import { formatMoney } from '../booking/format';

/** Service prices are starting prices: the doctor confirms the final one after the exam. */
export function fromPriceText(price: number, lang: 'mn' | 'en' = 'mn'): string {
  if (lang === 'en') return price > 0 ? `from ${formatMoney(price)}` : 'Free';
  return price > 0 ? `${formatMoney(price)}-аас эхлэх` : 'Үнэгүй';
}

/** "Өнөөдөр 10:00", "Маргааш 09:30" or "2026.12.17 14:00", in clinic time. */
export function nearestText(startsAt: string, now: Date = new Date(), lang: 'mn' | 'en' = 'mn'): string {
  const day = isoDay(startsAt);
  const today = isoDay(now);
  if (day === today) return `${lang === 'en' ? 'Today' : 'Өнөөдөр'} ${time(startsAt)}`;
  if (day === addDays(today, 1)) return `${lang === 'en' ? 'Tomorrow' : 'Маргааш'} ${time(startsAt)}`;
  return `${date(startsAt)} ${time(startsAt)}`;
}

/** "150,000₮-өөс" as in the design; a free service says so. */
export function priceFrom(price: number, lang: 'mn' | 'en' = 'mn'): string {
  if (price <= 0) return lang === 'en' ? 'Free' : 'Үнэгүй';
  return lang === 'en' ? `from ${formatMoney(price)}` : `${formatMoney(price)}-өөс`;
}
