import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { Material } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';

type Dashboard = {
  revenue: number;
  invoiced: number;
  unpaid: number;
  appointments: number;
  done: number;
  cancelled: number;
  noShow: number;
  newPatients: number;
  topServices: { name: string; count: number; revenue: number }[];
  doctorLoad: { id: string; name: string; count: number }[];
  lowStock: Material[];
};

const PERIOD_LABEL: Record<string, string> = { today: 'Өнөөдөр', week: 'Сүүлийн 7 хоног', month: 'Энэ сар' };

/** Admin cards for today, 7 days or this month, from real records. "+10" records a stock receipt. */
export function AdminCards({ period }: { period: string }) {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<Dashboard>(`/reports/dashboard?period=${period}`, token);
  const d = data.data;

  const receive = async (m: Material) => {
    try {
      await api(`/materials/${m.id}/receipts`, { token, body: { qty: 10 } });
      toast(`${m.name}: +10 ${m.unit} орлого бичлээ`);
      data.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="admin-cards">
      <ErrorText>{data.error}</ErrorText>
      <p className="text-sm text-white/85">{PERIOD_LABEL[period]}</p>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Орлого" value={d ? money(d.revenue) : '…'} hint="Төлсөн минус буцаалт" />
        <Stat label="Нэхэмжилсэн" value={d ? money(d.invoiced) : '…'} />
        <Stat label="Төлөгдөөгүй үлдэгдэл" value={d ? money(d.unpaid) : '…'} hint="Бүх нээлттэй нэхэмжлэх" />
        <Stat label="Шинэ өвчтөн" value={d ? String(d.newPatients) : '…'} />
        <Stat label="Захиалга" value={d ? String(d.appointments) : '…'} />
        <Stat label="Дууссан үзлэг" value={d ? String(d.done) : '…'} />
        <Stat label="Цуцалсан" value={d ? String(d.cancelled) : '…'} />
        <Stat label="Ирээгүй" value={d ? String(d.noShow) : '…'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Түгээмэл үйлчилгээ">
          {d && d.topServices.length === 0 && <Empty>Дууссан үзлэг алга.</Empty>}
          <ul className="flex flex-col gap-2">
            {d?.topServices.map((s) => (
              <li key={s.name} className="flex justify-between gap-2">
                <span>{s.name}</span>
                <span className="text-white/85">
                  {s.count} · {money(s.revenue)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Эмчийн ачаалал">
          {d && d.doctorLoad.length === 0 && <Empty>Захиалга алга.</Empty>}
          <ul className="flex flex-col gap-2">
            {d?.doctorLoad.map((x) => (
              <li key={x.id} className="flex justify-between gap-2">
                <span>{x.name || 'Нэргүй эмч'}</span>
                <span>{x.count}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Бараа материал дуусах дөхсөн" testId="low-stock">
          {d && d.lowStock.length === 0 && <Empty>Бүх материал хангалттай.</Empty>}
          <ul className="flex flex-col gap-2">
            {d?.lowStock.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span>
                  {m.name}: {m.qty} / {m.minQty} {m.unit}
                </span>
                <Button size="sm" onClick={() => void receive(m)}>
                  +10
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <div className="text-sm text-white/80">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-white/70">{hint}</div>}
    </Card>
  );
}
