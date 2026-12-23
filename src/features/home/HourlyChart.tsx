import { hourOf } from '../../lib/format';
import type { DayAppointment } from '../../lib/types';
import { Card } from '../shell/ui';

/** Appointments per hour today. Tapping a bar filters the list to that hour. */
export function HourlyChart(props: {
  appointments: DayAppointment[];
  hour: number | null;
  onHour: (h: number | null) => void;
}) {
  const live = props.appointments.filter((a) => a.status !== 'cancelled');
  const hours = Array.from({ length: 13 }, (_, i) => i + 8);
  const counts = hours.map((h) => live.filter((a) => hourOf(a.startsAt) === h).length);
  const max = Math.max(1, ...counts);
  return (
    <Card title="Цагийн ачаалал" testId="hourly-chart">
      <div className="flex h-44 items-end gap-1">
        {hours.map((h, i) => (
          <button
            key={h}
            type="button"
            aria-label={`${h}:00 цагт ${counts[i]} захиалга`}
            aria-pressed={props.hour === h}
            onClick={() => props.onHour(props.hour === h ? null : h)}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            <span className="text-xs font-extrabold">{counts[i] || ''}</span>
            <span
              className={`w-full rounded-[8px] transition ${props.hour === h || (props.hour === null && counts[i] === max && counts[i] > 0) ? 'bg-accent' : 'bg-[#bfdcfa] hover:bg-[#9cc8f6]'}`}
              style={{ height: `${(counts[i] / max) * 80 + 4}%` }}
            />
            <span className="text-[10px] leading-none font-bold text-ink-2 tabular-nums">{h}</span>
          </button>
        ))}
      </div>
      {props.hour !== null && (
        <p className="mt-2 text-sm text-ink-2">
          {props.hour}:00 цагийн захиалгыг харуулж байна.{' '}
          <button type="button" className="underline" onClick={() => props.onHour(null)}>
            Бүгдийг харах
          </button>
        </p>
      )}
    </Card>
  );
}
