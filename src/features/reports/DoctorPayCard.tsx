import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { lastMonth, savePay } from './month';

type Row = {
  staffId: string;
  name: string;
  revenue: number;
  commissionPercent: number;
  commission: number;
  minutes: number;
  hourlyRate: number;
  hourlyPay: number;
  total: number;
};
type Pay = { month: string; rows: Row[]; lastRun: { createdAt: string } | null };

const hours = (m: number) => `${Math.floor(m / 60)} цаг ${m % 60} мин`;

/** Doctor pay: % of collected revenue plus ₮ per clocked hour; one button saves the month. */
export function DoctorPayCard() {
  const { token } = useStaff();
  const toast = useToast();
  const [month, setMonth] = useState(lastMonth);
  const data = useApi<Pay>(`/reports/doctor-pay?month=${month}`, token);
  const [edit, setEdit] = useState<Record<string, { pct: string; rate: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const rows = Array.isArray(data.data?.rows) ? data.data.rows : [];

  const field = (r: Row) => edit[r.staffId] ?? { pct: String(r.commissionPercent), rate: String(r.hourlyRate) };
  const save = async (r: Row) => {
    setError(null);
    const f = field(r);
    try {
      await savePay(token, r.staffId, Number(f.pct || 0), Number(f.rate || 0));
      toast('Хадгаллаа');
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const run = async () => {
    setError(null);
    try {
      await api('/reports/doctor-pay', { token, body: { month } });
      toast(`${month.replace('-', '.')} сарын цалин хадгалагдлаа`);
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card
      title="Эмчийн цалин"
      testId="doctor-pay"
      actions={
        <input
          className="field"
          type="month"
          aria-label="Цалингийн сар"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      }
    >
      <ErrorText>{data.error ?? error}</ErrorText>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-2">
              <th className="py-2">Эмч</th>
              <th>Шимтгэл %</th>
              <th>Цагийн хөлс ₮</th>
              <th className="text-right">Орлого</th>
              <th className="text-right">Ирц</th>
              <th className="text-right">Нийт цалин</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const f = field(r);
              return (
                <tr key={r.staffId} data-testid="pay-row" className="border-t border-white/50">
                  <td className="py-2 font-bold">{r.name}</td>
                  <td>
                    <input
                      className="field w-20"
                      inputMode="numeric"
                      aria-label={`${r.name}: шимтгэлийн хувь`}
                      value={f.pct}
                      onChange={(e) =>
                        setEdit((x) => ({
                          ...x,
                          [r.staffId]: { ...f, pct: e.target.value.replace(/\D/g, '').slice(0, 3) },
                        }))
                      }
                    />
                  </td>
                  <td>
                    <input
                      className="field w-28"
                      inputMode="numeric"
                      aria-label={`${r.name}: цагийн хөлс`}
                      value={f.rate}
                      onChange={(e) =>
                        setEdit((x) => ({
                          ...x,
                          [r.staffId]: { ...f, rate: e.target.value.replace(/\D/g, '').slice(0, 7) },
                        }))
                      }
                    />
                  </td>
                  <td className="text-right">{money(r.revenue)}</td>
                  <td className="text-right">{hours(r.minutes)}</td>
                  <td className="text-right font-extrabold" data-testid="pay-total">
                    {money(r.total)}
                  </td>
                  <td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => void save(r)}>
                      Хадгалах
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => void run()}>Сарын цалин бодож хадгалах</Button>
        <span className="muted text-xs">
          {data.data?.lastRun ? `Сүүлд хадгалсан: ${dateTime(data.data.lastRun.createdAt)}` : 'Энэ сард хадгалаагүй.'}{' '}
          Цалин = орлого × шимтгэл % + ирцийн цаг × цагийн хөлс.
        </span>
      </div>
    </Card>
  );
}
