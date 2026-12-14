import { api } from '../../lib/api';
import { isoDay } from '../../lib/format';

/** The previous clinic month, "YYYY-MM". */
export function lastMonth(today = isoDay()): string {
  const [y, m] = today.slice(0, 7).split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export async function savePay(token: string, id: string, commissionPercent: number, hourlyRate: number) {
  return api(`/staff/${id}/pay`, { token, method: 'PATCH', body: { commissionPercent, hourlyRate } });
}
