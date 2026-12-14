import { formatTugrik } from '../../lib/money';

export interface Instalment {
  /** Clinic-local "YYYY-MM-DD". */
  dueDate: string;
  amount: number;
}

export const MAX_INSTALMENTS = 12;

/**
 * A schedule splits what is still owed: 1 to 12 parts, whole tugriks, dates from today on and
 * strictly increasing, and the parts add up to the balance exactly. Returns a refusal or null.
 */
export function checkInstalments(items: Instalment[], balance: number, today: string): string | null {
  if (balance <= 0) return 'Энэ нэхэмжлэх бүрэн төлөгдсөн байна. Хуваах үлдэгдэл алга.';
  if (items.length < 1 || items.length > MAX_INSTALMENTS) {
    return `Хуваарь 1-${MAX_INSTALMENTS} хэсэгтэй байна.`;
  }
  if (items.some((i) => !Number.isInteger(i.amount) || i.amount < 1)) {
    return 'Хэсэг бүрийн дүн 1₮-өөс их бүхэл тоо байна.';
  }
  if (items[0].dueDate < today) return 'Төлөх огноо өнөөдрөөс хойш байна.';
  for (let i = 1; i < items.length; i += 1) {
    if (items[i].dueDate <= items[i - 1].dueDate) return 'Төлөх огноонууд дараалан өсөх ёстой. Огноогоо засна уу.';
  }
  const sum = items.reduce((s, i) => s + i.amount, 0);
  if (sum !== balance) {
    return `Хэсгүүдийн нийлбэр үлдэгдэлтэй (${formatTugrik(balance)}) тэнцүү байна. Одоо ${formatTugrik(sum)} байна.`;
  }
  return null;
}

/**
 * The first part not yet covered by what was paid since the schedule was made, with what is
 * left of it. Overdue when its date has passed.
 */
export function nextInstalment(
  items: Instalment[],
  paidSincePlan: number,
  today: string,
): { dueDate: string; amount: number; overdue: boolean } | null {
  let covered = 0;
  for (const item of items) {
    covered += item.amount;
    if (covered > paidSincePlan) {
      return {
        dueDate: item.dueDate,
        amount: Math.min(item.amount, covered - paidSincePlan),
        overdue: item.dueDate < today,
      };
    }
  }
  return null;
}
