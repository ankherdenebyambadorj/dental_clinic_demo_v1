import { useState } from 'react';
import { isoDay, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { monthArrows, monthOf, shiftMonthKey } from './change';

type DoctorRevenue = { id: string | null; name: string | null; revenue: number };

/** Paid minus refunded per doctor of the visit. Bundle invoices have no visit doctor. */
export function RevenueByDoctorCard({ rows }: { rows: DoctorRevenue[] | null }) {
  return (
    <Card title="Эмч тус бүрийн орлого" testId="revenue-by-doctor">
      {rows && rows.length === 0 && <Empty>Орлого алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows?.map((r) => (
          <li key={r.id ?? 'none'} className="flex justify-between gap-2">
            <span>{r.id ? r.name || 'Нэргүй эмч' : 'Багц ба бусад'}</span>
            <span className="font-bold tabular-nums">{money(r.revenue)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type Summary = {
  month: string;
  total: number;
  lateCancels: number;
  noShows: number;
  byWho: { patient: number; staff: number };
  reasons: { reason: string; count: number }[];
};

/** Monthly count of cancellations by reason, with late cancels and no-shows. */
export function CancellationCard() {
  const { token } = useStaff();
  const current = monthOf(isoDay());
  const [month, setMonth] = useState(current);
  const data = useApi<Summary>(`/reports/cancellations?month=${month}`, token);
  const d = data.data;
  const arrows = monthArrows(month);
  return (
    <Card
      title={`Цуцлалтын шалтгаан · ${month.replace('-', '.')}`}
      testId="cancellation-card"
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={() => setMonth(shiftMonthKey(month, -1))}>
            {arrows.prev}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={month >= current}
            onClick={() => setMonth(shiftMonthKey(month, 1))}
          >
            {arrows.next}
          </Button>
        </>
      }
    >
      <ErrorText>{data.error}</ErrorText>
      {d && (
        <p className="muted mb-3 text-sm">
          Нийт {d.total} · өвчтөн {d.byWho.patient} · ажилтан {d.byWho.staff} · хоцорсон {d.lateCancels} · ирээгүй{' '}
          {d.noShows}
        </p>
      )}
      {d && d.reasons.length === 0 && <Empty>Энэ сард цуцлалт алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {d?.reasons.map((r) => (
          <li key={r.reason} className="flex justify-between gap-2">
            <span>{r.reason}</span>
            <span className="font-bold tabular-nums">{r.count}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
