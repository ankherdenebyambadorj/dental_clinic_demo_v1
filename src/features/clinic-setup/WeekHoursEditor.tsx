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

const timeLook = 'rounded-xl border border-white/40 bg-white/20 px-2 py-1 text-white';

/** Working days with start and end time. A day without hours is closed. */
export function WeekHoursEditor({ value, onChange }: { value: WeekHours; onChange: (v: WeekHours) => void }) {
  const setDay = (day: Day, hours: [string, string] | null) => {
    const next = { ...value };
    if (hours) next[day] = hours;
    else delete next[day];
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-2">
      {WEEKDAYS.map(([day, label]) => {
        const hours = value[day];
        return (
          <div key={day} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex w-28 items-center gap-2">
              <input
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
                –
                <input
                  aria-label={`${label} дуусах`}
                  type="time"
                  className={timeLook}
                  value={hours[1]}
                  onChange={(e) => setDay(day, [hours[0], e.target.value])}
                />
              </>
            ) : (
              <span className="text-white/70">Амарна</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
