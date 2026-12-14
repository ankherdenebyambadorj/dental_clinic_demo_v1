import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { changeText } from './change';
import { CancellationCard, RevenueByDoctorCard } from './ReportCards';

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
  change: { revenue: number | null; visits: number | null };
  revenueByDoctor: { id: string | null; name: string | null; revenue: number }[];
};

const PERIOD_LABEL: Record<string, string> = { today: 'Өнөөдөр', week: 'Сүүлийн 7 хоног', month: 'Энэ сар' };

/** Admin cards for today, 7 days or this month, from real records. */
export function AdminCards({ period }: { period: string }) {
  const { token } = useStaff();
  const data = useApi<Dashboard>(`/reports/dashboard?period=${period}`, token);
  const d = data.data;

  return (
    <div className="flex flex-col gap-4" data-testid="admin-cards">
      <ErrorText>{data.error}</ErrorText>
      <p className="text-sm text-ink-2">{PERIOD_LABEL[period]}</p>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Орлого"
          value={d ? money(d.revenue) : '…'}
          hint="Төлсөн минус буцаалт"
          change={d?.change.revenue ?? null}
          testId="stat-revenue"
        />
        <Stat label="Нэхэмжилсэн" value={d ? money(d.invoiced) : '…'} />
        <Stat label="Төлөгдөөгүй үлдэгдэл" value={d ? money(d.unpaid) : '…'} hint="Бүх нээлттэй нэхэмжлэх" />
        <Stat label="Шинэ өвчтөн" value={d ? String(d.newPatients) : '…'} />
        <Stat label="Захиалга" value={d ? String(d.appointments) : '…'} />
        <Stat
          label="Дууссан үзлэг"
          value={d ? String(d.done) : '…'}
          change={d?.change.visits ?? null}
          testId="stat-visits"
        />
        <Stat label="Цуцалсан" value={d ? String(d.cancelled) : '…'} />
        <Stat label="Ирээгүй" value={d ? String(d.noShow) : '…'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <RevenueByDoctorCard rows={d?.revenueByDoctor ?? null} />
        <CancellationCard />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Түгээмэл үйлчилгээ">
          {d && d.topServices.length === 0 && <Empty>Дууссан үзлэг алга.</Empty>}
          <ul className="flex flex-col gap-2">
            {d?.topServices.map((s) => (
              <li key={s.name} className="flex justify-between gap-2">
                <span>{s.name}</span>
                <span className="text-ink-2">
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
      </div>
    </div>
  );
}

function Stat(props: { label: string; value: string; hint?: string; change?: number | null; testId?: string }) {
  const text = changeText(props.change ?? null);
  const up = (props.change ?? 0) > 0;
  return (
    <Card testId={props.testId}>
      <div className="text-sm text-ink-2">{props.label}</div>
      <div className="text-2xl font-extrabold tabular-nums">{props.value}</div>
      {text && (
        <div className={`text-xs font-bold ${up ? 'text-ok-fg' : 'text-ink-2'}`} data-testid="change">
          {text} <span className="font-normal">өмнөх хугацаанаас</span>
        </div>
      )}
      {props.hint && <div className="text-xs text-ink-2">{props.hint}</div>}
    </Card>
  );
}
