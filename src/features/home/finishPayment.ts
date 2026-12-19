import { money } from '../../lib/format';

export type DeskMethod = 'cash' | 'card' | 'transfer';
export const DESK_METHODS: { id: DeskMethod; label: string }[] = [
  { id: 'cash', label: 'Бэлэн' },
  { id: 'card', label: 'Карт' },
  { id: 'transfer', label: 'Данс' },
];

/** "50,000₮" or "50 000" -> 50000; empty -> NaN. */
export const parseAmount = (text: string) => {
  const digits = text.replace(/[\s,₮]/g, '');
  return digits === '' ? NaN : Number(digits);
};

type Choice = 'later' | { method: DeskMethod | null; amount: string };

/** The finish request body, or the Mongolian reason it cannot be sent yet. The server checks the same. */
export function finishBody(choice: Choice, total: number): { body?: object; error?: string } {
  if (choice === 'later') return { body: {} };
  if (!choice.method) return { error: 'Төлбөрийн хэлбэрээ сонгоно уу: Бэлэн, Карт эсвэл Данс.' };
  const amount = parseAmount(choice.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > total) {
    return { error: `Төлбөрийн дүн 1₮-өөс ${money(total)} хүртэл байна. Дүнгээ засна уу.` };
  }
  return { body: { payment: { method: choice.method, amount } } };
}
