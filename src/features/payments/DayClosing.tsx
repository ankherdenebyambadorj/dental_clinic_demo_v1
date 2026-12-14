import { useState } from 'react';
import { addDays, dayLabel, isoDay, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Button, Card, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { CashCount } from './CashCount';

type Totals = {
  date: string;
  cash: number;
  card: number;
  transfer: number;
  qpay?: number;
  refunds: number;
  net: number;
  count: number;
};

/** End of day: what reception should hold in the drawer (Бэлэн) and see on the bank side (Карт, Данс). */
export function DayClosing() {
  const { token } = useStaff();
  const [day, setDay] = useState(isoDay());
  const totals = useApi<Totals>(`/payments/day-totals?date=${day}`, token);
  const t = totals.data;
  const today = isoDay();
  return (
    <>
      <Card
        title={`Өдрийн хаалт · ${dayLabel(day)}`}
        testId="day-closing"
        actions={
          <>
            <Button size="sm" variant="ghost" onClick={() => setDay(addDays(day, -1))}>
              Өмнөх өдөр
            </Button>
            <Button size="sm" variant="ghost" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>
              Дараах өдөр
            </Button>
          </>
        }
      >
        <ErrorText>{totals.error}</ErrorText>
        {t && (
          <>
            <div className={`grid gap-3 ${t.qpay ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
              <Total label="Бэлэн" value={t.cash} testId="total-cash" />
              <Total label="Карт" value={t.card} testId="total-card" />
              <Total label="Данс" value={t.transfer} testId="total-transfer" />
              {Boolean(t.qpay) && <Total label="QPay" value={t.qpay ?? 0} testId="total-qpay" />}
            </div>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
              <div className="glass-item p-3">
                <dt className="text-xs text-ink-2">Төлбөрийн тоо</dt>
                <dd className="font-extrabold">{t.count}</dd>
              </div>
              <div className="glass-item p-3">
                <dt className="text-xs text-ink-2">Буцаалт</dt>
                <dd className="font-extrabold">{t.refunds ? `−${money(t.refunds)}` : money(0)}</dd>
              </div>
              <div className="glass-item p-3">
                <dt className="text-xs text-ink-2">Цэвэр орлого</dt>
                <dd className="font-extrabold" data-testid="total-net">
                  {money(t.net)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-ink-2">Хүчингүй болгосон төлбөрийг тооцохгүй.</p>
          </>
        )}
      </Card>
      <CashCount key={day} day={day} />
    </>
  );
}

function Total({ label, value, testId }: { label: string; value: number; testId: string }) {
  return (
    <div className="glass-item p-4">
      <div className="text-sm text-ink-2">{label}</div>
      <div className="text-2xl font-extrabold" data-testid={testId}>
        {money(value)}
      </div>
    </div>
  );
}
