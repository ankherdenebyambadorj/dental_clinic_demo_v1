import { time } from '../../lib/format';
import { STATUS_LABELS, type DayAppointment } from '../../lib/types';
import { OFF_LABELS, type CalendarDay } from './calendar';
import { ReviewMark } from './ReviewMark';

const START_MIN = 8 * 60;
const END_MIN = 20 * 60;
const PX = 1.2;

const STATUS_COLORS: Record<DayAppointment['status'], string> = {
  requested: 'bg-warn-bg text-warn-fg',
  confirmed: 'bg-white text-ink',
  arrived: 'bg-ok-bg text-ok-fg',
  in_treatment: 'bg-ink text-white',
  done: 'bg-tint',
  cancelled: 'bg-bad-bg text-bad-fg line-through',
};

/** Hours outside work: grey with thin stripes, so a free white stretch reads as bookable. */
const OFF_LOOK = 'bg-[#e4e9f1] bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(15,30,60,0.05)_6px_12px)]';

function minutesOf(iso: string): number {
  const [h, m] = time(iso).split(':').map(Number);
  return h * 60 + m;
}

const clampTop = (minutes: number) => (Math.min(Math.max(minutes, START_MIN), END_MIN) - START_MIN) * PX;

/** "Амралтын өдөр", the holiday's name or "Чөлөөтэй". */
export function offLabel(day: CalendarDay): string {
  if (day.off === 'holiday' && day.holiday) return day.holiday;
  return day.off ? OFF_LABELS[day.off] : '';
}

export function PendingLeave() {
  return <span className="pill pill-warn mt-1 text-[11px]">Чөлөө: Хүлээгдэж буй</span>;
}

export interface Column {
  key: string;
  title: string;
  day: CalendarDay;
}

/** The time grid: one column per doctor (a day) or per day (one doctor's week). */
export function TimeGrid(props: { columns: Column[]; onPick: (a: DayAppointment) => void; narrow?: boolean }) {
  return (
    <div className="flex gap-2 overflow-x-auto">
      <div className="relative w-10 shrink-0" style={{ height: (END_MIN - START_MIN) * PX + 74 }}>
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} className="absolute text-xs text-ink-2" style={{ top: 64 + i * 60 * PX - 6 }}>
            {String(8 + i).padStart(2, '0')}:00
          </span>
        ))}
      </div>
      {props.columns.map((c) => (
        <div
          key={c.key}
          data-testid="day-column"
          data-off={c.day.off ?? undefined}
          className={`${props.narrow ? 'min-w-28' : 'min-w-40'} flex-1`}
        >
          <div className="flex h-16 flex-col items-center justify-start text-center text-sm">
            <b className="w-full truncate">{c.title}</b>
            <span className="muted text-xs" data-testid="column-hours">
              {c.day.hours ? `${c.day.hours[0]}–${c.day.hours[1]}` : offLabel(c.day)}
            </span>
            {c.day.leaveRequest && <PendingLeave />}
          </div>
          <div className="relative overflow-hidden rounded-2xl bg-tint" style={{ height: (END_MIN - START_MIN) * PX }}>
            <OffHours day={c.day} />
            {c.day.appointments.map((a) => {
              const top = clampTop(minutesOf(a.startsAt));
              const height = Math.max(24, (minutesOf(a.endsAt) - minutesOf(a.startsAt)) * PX - 2);
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid="grid-item"
                  onClick={() => props.onPick(a)}
                  className={`absolute inset-x-1 z-10 overflow-hidden rounded-xl px-2 py-1 text-left text-xs shadow ${STATUS_COLORS[a.status]}`}
                  style={{ top, height }}
                >
                  <b>{time(a.startsAt)}</b> {a.needsReview && <ReviewMark compact />} {a.patientName} · {a.serviceName}{' '}
                  · {STATUS_LABELS[a.status]}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Grey blocks before and after the working hours, or over the whole day when not working. */
function OffHours({ day }: { day: CalendarDay }) {
  if (!day.hours) {
    return (
      <div data-testid="off-hours" className={`absolute inset-0 flex items-start justify-center pt-6 ${OFF_LOOK}`}>
        <span className="pill text-[11px]">{offLabel(day)}</span>
      </div>
    );
  }
  const [from, to] = day.hours.map((h) => {
    const [hh, mm] = h.split(':').map(Number);
    return hh * 60 + mm;
  });
  return (
    <>
      {from > START_MIN && (
        <div
          data-testid="off-hours"
          className={`absolute inset-x-0 top-0 ${OFF_LOOK}`}
          style={{ height: clampTop(from) }}
        />
      )}
      {to < END_MIN && (
        <div
          data-testid="off-hours"
          className={`absolute inset-x-0 bottom-0 ${OFF_LOOK}`}
          style={{ height: (END_MIN - START_MIN) * PX - clampTop(to) }}
        />
      )}
    </>
  );
}

const WEEK_HEAD = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];

/** One doctor's month: a card per day with hours, days off and the first bookings. */
export function MonthGrid(props: { days: CalendarDay[]; month: string; onOpenDay: (date: string) => void }) {
  return (
    <div data-testid="month-grid">
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink-2 sm:gap-2">
        {WEEK_HEAD.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-1 sm:gap-2">
        {props.days.map((d) => {
          const inMonth = d.date.slice(0, 7) === props.month;
          const live = d.appointments.filter((a) => a.status !== 'cancelled');
          return (
            <li key={d.date} data-testid="month-day" data-off={d.off ?? undefined} className="min-w-0">
              <button
                type="button"
                onClick={() => props.onOpenDay(d.date)}
                aria-label={`${d.date.replaceAll('-', '.')} өдрийг нээх`}
                className={`flex h-full min-h-20 w-full flex-col items-start gap-0.5 rounded-2xl p-1.5 text-left text-[11px] sm:min-h-28 sm:p-2 sm:text-xs ${
                  d.off ? OFF_LOOK : 'bg-tint hover:bg-[#e8f0fd]'
                } ${inMonth ? '' : 'opacity-50'}`}
              >
                <b className="text-sm">{Number(d.date.slice(8))}</b>
                {/* Phones get the short form: "09–18", "4"; the stripes already mark a day off. */}
                <span className="muted max-w-full truncate">
                  <span className="sm:hidden">
                    {d.hours ? `${d.hours[0].slice(0, 2)}–${d.hours[1].slice(0, 2)}` : ''}
                  </span>
                  <span className="hidden sm:inline">{d.hours ? `${d.hours[0]}–${d.hours[1]}` : offLabel(d)}</span>
                </span>
                {d.leaveRequest && (
                  <span className="pill pill-warn max-w-full px-1.5 text-[10px]" title="Чөлөөний хүсэлт хүлээгдэж буй">
                    <span className="sm:hidden">?</span>
                    <span className="hidden sm:inline">Чөлөө?</span>
                  </span>
                )}
                {live.length > 0 && (
                  <span className="pill pill-ink max-w-full px-1.5 text-[10px]" data-testid="month-count">
                    {live.length}
                    <span className="hidden sm:inline">&nbsp;захиалга</span>
                  </span>
                )}
                {live.slice(0, 3).map((a) => (
                  <span key={a.id} className="hidden max-w-full truncate sm:block">
                    {time(a.startsAt)} {a.patientName}
                  </span>
                ))}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
