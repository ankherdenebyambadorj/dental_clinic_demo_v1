import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { formatDate, formatTime, weekdayLabel } from './format';
import { Empty, ErrorText } from '../mobile/ui';

export const DAYS_AHEAD = 14;

/** Date list; the free times of the chosen date come from the server. */
export function TimeChooser(props: {
  dates: string[];
  timesPath: (date: string) => string;
  onPick: (iso: string) => void;
}) {
  const { read } = usePatient();
  const [date, setDate] = useState<string | null>(null);
  const [times, setTimes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { timesPath } = props;

  useEffect(() => {
    if (!date) return;
    let alive = true;
    read<{ times: string[] }>(timesPath(date))
      .then((r) => alive && setTimes(r.times))
      .catch(
        (err: unknown) => alive && setError(err instanceof ApiError ? err.message : 'Сул цагийг ачаалж чадсангүй.'),
      );
    return () => {
      alive = false;
    };
  }, [date, read, timesPath]);

  const pickDate = (d: string) => {
    setError(null);
    setTimes(null);
    setDate(d);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="mb-2 font-bold">Аль өдөр ирэх вэ?</h3>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {props.dates.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pickDate(d)}
              aria-pressed={d === date}
              data-testid="date-option"
              className={`flex min-w-20 flex-col items-center rounded-2xl px-3 py-2 text-sm ${d === date ? 'bg-ink text-white' : 'bg-white/45'}`}
            >
              <span>{weekdayLabel(d)}</span>
              <span className="font-extrabold">{formatDate(`${d}T04:00:00Z`).slice(5)}</span>
            </button>
          ))}
        </div>
      </div>
      {date && (
        <div>
          <h3 className="mb-2 font-bold">Хэдэн цагт?</h3>
          <ErrorText text={error} />
          {times === null && !error && <p className="text-ink-2">Ачаалж байна…</p>}
          {times?.length === 0 && <Empty text="Энэ өдөр сул цаг алга. Өөр өдөр сонгоно уу." />}
          <div className="grid grid-cols-4 gap-2">
            {times?.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => props.onPick(t)}
                data-testid="time-option"
                className="rounded-xl bg-white/50 py-2 text-sm font-bold hover:bg-white/60"
              >
                {formatTime(t)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
