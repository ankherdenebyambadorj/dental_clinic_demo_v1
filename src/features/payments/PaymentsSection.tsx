import { money, date } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { InvoiceRow } from '../../lib/types';
import { Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { InvoiceDetail } from './InvoiceDetail';

const STATUS_FOR_TAB: Record<string, string> = { unpaid: 'unpaid', paid: 'paid', all: 'all' };

/** Unpaid / paid / all invoices. Detail is an invoice id, or `patient:<id>` for one patient's invoices. */
export function PaymentsSection({ tab, detail }: { tab: string; detail: string }) {
  const { token, go } = useStaff();
  const patientId = detail.startsWith('patient:') ? detail.slice('patient:'.length) : '';
  const invoiceId = detail && !patientId ? detail : '';
  const status = STATUS_FOR_TAB[tab] ?? 'unpaid';
  const list = useApi<{ invoices: InvoiceRow[] }>(
    invoiceId ? null : `/invoices?status=${status}${patientId ? `&patientId=${patientId}` : ''}`,
    token,
  );

  if (invoiceId) return <InvoiceDetail id={invoiceId} onBack={() => go('payments', tab)} />;
  const rows = list.data?.invoices ?? [];
  const due = rows.filter((i) => !i.voidedAt).reduce((s, i) => s + i.balance, 0);
  return (
    <Card
      title={patientId && rows[0] ? `${rows[0].patientName} — нэхэмжлэх` : 'Нэхэмжлэх'}
      testId="invoice-list"
      actions={due > 0 && <span className="rounded-full bg-rose-500/70 px-3 py-1 text-sm">Үлдэгдэл {money(due)}</span>}
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Нэхэмжлэх алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              data-testid="invoice-row"
              onClick={() => go('payments', tab, i.id)}
              className="flex w-full flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20"
            >
              <span className="flex-1 font-medium">{i.patientName}</span>
              <span className="text-sm">{date(i.createdAt)}</span>
              <span className="text-sm">{money(i.total)}</span>
              {i.voidedAt ? (
                <span className="text-xs">Хүчингүй</span>
              ) : i.balance > 0 ? (
                <span className="rounded-full bg-rose-500/70 px-2 text-xs">Үлдэгдэл {money(i.balance)}</span>
              ) : (
                <span className="rounded-full bg-emerald-500/70 px-2 text-xs">Төлөгдсөн</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
