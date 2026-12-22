import type { ReactNode } from 'react';
import { Banknote, ReceiptText, UserPlus, Wallet } from 'lucide-react';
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
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat
          label="Орлого"
          icon={<Banknote {...ICON} />}
          tone="bg-ok-bg text-ok-fg"
          value={d ? money(d.revenue) : '…'}
          hint="Төлсөн минус буцаалт"
          change={d?.change.revenue ?? null}
          testId="stat-revenue"
        />
        <Stat
          label="Нэхэмжилсэн"
          icon={<ReceiptText {...ICON} />}
          tone="bg-info-bg text-accent-2"
          value={d ? money(d.invoiced) : '…'}
        />
        <Stat
          label="Төлөгдөөгүй үлдэгдэл"
          icon={<Wallet {...ICON} />}
          tone="bg-warn-bg text-warn-strong"
          value={d ? money(d.unpaid) : '…'}
          hint="Бүх нээлттэй нэхэмжлэх"
        />
        <Stat
          label="Шинэ өвчтөн"
          icon={<UserPlus {...ICON} />}
          tone="bg-info-bg text-accent-2"
          value={d ? String(d.newPatients) : '…'}
        />
      </div>
      <Card>
        <div className="grid grid-cols-2 gap-y-3 md:grid-cols-4">
          <Count label="Захиалга" dot="bg-accent" value={d ? String(d.appointments) : '…'} />
          <Count
            label="Дууссан үзлэг"
            dot="bg-[#16a34a]"
            value={d ? String(d.done) : '…'}
            change={d?.change.visits ?? null}
            testId="stat-visits"
          />
          <Count label="Цуцалсан" dot="bg-warn" value={d ? String(d.cancelled) : '…'} />
          <Count label="Ирээгүй" dot="bg-[#dc2626]" value={d ? String(d.noShow) : '…'} />
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <RevenueByDoctorCard rows={d?.revenueByDoctor ?? null} />
        <CancellationCard />
      </div>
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
    </div>
  );
}

const ICON = { 'aria-hidden': true, className: 'h-[18px] w-[18px]', strokeWidth: 2 } as const;

function Change({ change }: { change: number | null }) {
  const text = changeText(change);
  if (!text) return null;
  return (
    <div className={`text-xs font-bold ${(change ?? 0) > 0 ? 'text-ok-fg' : 'text-ink-2'}`} data-testid="change">
      {text} <span className="font-normal">өмнөх хугацаанаас</span>
    </div>
  );
}

/** Money and patient totals: a coloured icon tile, the label, then the figure. */
function Stat(props: {
  label: string;
  icon: ReactNode;
  tone: string;
  value: string;
  hint?: string;
  change?: number | null;
  testId?: string;
}) {
  return (
    <Card testId={props.testId}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ${props.tone}`}>
          {props.icon}
        </span>
        <span className="min-w-0 text-[13px] leading-tight font-bold text-ink-2">{props.label}</span>
      </div>
      <div className="mt-2.5 text-[22px] font-extrabold tracking-tight tabular-nums md:text-[26px]">{props.value}</div>
      <Change change={props.change ?? null} />
      {props.hint && <div className="text-xs text-ink-2">{props.hint}</div>}
    </Card>
  );
}

/** One of the four appointment counts that share a card, each after a coloured dot. */
function Count(props: { label: string; dot: string; value: string; change?: number | null; testId?: string }) {
  return (
    <div
      className="min-w-0 px-3 md:border-l md:border-ink/10 md:first:border-l-0 md:first:pl-0"
      data-testid={props.testId}
    >
      <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink-2">
        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${props.dot}`} />
        {props.label}
      </div>
      <div className="text-[22px] font-extrabold tabular-nums md:text-[24px]">{props.value}</div>
      <Change change={props.change ?? null} />
    </div>
  );
}
