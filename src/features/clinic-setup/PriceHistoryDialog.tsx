import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { Service } from '../../lib/types';
import { Dialog, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';

type Change = { oldPrice: number; newPrice: number; changedAt: string; changedByName: string };

/** Who changed the price, when, from what to what. */
export function PriceHistoryDialog({ service, onClose }: { service: Service; onClose: () => void }) {
  const { token } = useStaff();
  const data = useApi<{ history: Change[] }>(`/services/${service.id}/price-history`, token);
  const rows = data.data?.history ?? [];
  return (
    <Dialog title={`${service.name}: үнийн түүх`} onClose={onClose}>
      <ErrorText>{data.error}</ErrorText>
      {data.data && rows.length === 0 && <Empty>Үнэ өөрчлөгдөөгүй.</Empty>}
      <ul className="flex flex-col gap-2" data-testid="price-history">
        {rows.map((c) => (
          <li key={c.changedAt} className="rounded-2xl bg-white/40 p-3 text-sm">
            <span className="font-bold tabular-nums">
              {money(c.oldPrice)} → {money(c.newPrice)}
            </span>
            <span className="muted block text-xs">
              {c.changedByName || 'Нэргүй'} · {dateTime(c.changedAt)}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
