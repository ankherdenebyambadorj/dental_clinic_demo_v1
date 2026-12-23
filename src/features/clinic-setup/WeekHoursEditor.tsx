import type { WeekHours } from '../../lib/types';

export const WEEKDAYS = [
  ['mon', 'Даваа'],
  ['tue', 'Мягмар'],
  ['wed', 'Лхагва'],
  ['thu', 'Пүрэв'],
  ['fri', 'Баасан'],
  ['sat', 'Бямба'],
  ['sun', 'Ням'],
] as const;

type Day = (typeof WEEKDAYS)[number][0];

const timeLook =
  'h-10 w-[84px] rounded-[12px] border border-[#d8e4f5] bg-white px-1 text-[13px] sm:w-[118px] sm:px-2 sm:text-sm text-center font-bold text-ink';

/** Working days with start and end time. A day without hours is closed. */
export function WeekHoursEditor({ value, onChange }: { value: WeekHours; onChange: (v: WeekHours) => void }) {
  const setDay = (day: Day, hours: [string, string] | null) => {
    const next = { ...value };
    if (hours) next[day] = hours;
    else delete next[day];
    onChange(next);
  };
  return (
    <div className="flex flex-col">
      {WEEKDAYS.map(([day, label]) => {
        const hours = value[day];
        return (
          <div
            key={day}
            className="flex min-h-[52px] items-center gap-1.5 sm:gap-2 border-b border-[#e3ebf6] py-1.5 text-sm last:border-b-0"
          >
            <label className="mr-auto flex w-[100px] shrink-0 items-center gap-2.5 font-bold sm:w-32">
              <input
                className="switch"
                type="checkbox"
                checked={!!hours}
                onChange={(e) => setDay(day, e.target.checked ? ['09:00', '18:00'] : null)}
              />
              {label}
            </label>
            {hours ? (
              <>
                <input
                  aria-label={`${label} эхлэх`}
                  type="time"
                  className={timeLook}
                  value={hours[0]}
                  onChange={(e) => setDay(day, [e.target.value, hours[1]])}
                />
                <span className="text-ink-2">–</span>
                <input
                  aria-label={`${label} дуусах`}
                  type="time"
                  className={timeLook}
                  value={hours[1]}
                  onChange={(e) => setDay(day, [hours[0], e.target.value])}
                />
              </>
            ) : (
              <span className="pill text-ink-2">Амралт</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
