import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { clinicInstant, date, isoDay, time } from '../../lib/format';
import { useStaff } from '../staff/context';
import { useTeamData, type TeamClient } from './client';

type Entry = {
  id: string;
  name: string;
  clockIn: string;
  clockOut: string | null;
  inAccuracyM: number | null;
  outAccuracyM: number | null;
  autoClosed: boolean;
  correctedAt: string | null;
  correctionReason: string | null;
};

const accuracy = (m: number | null) => (m === null ? '' : ` ±${m} м`);

/** «Ирцийн цаг» entries of the month: auto-closed shifts are flagged and the admin corrects times with a reason. */
export function TimeEntries(props: { client: TeamClient; month: string; onChanged: () => void }) {
  const list = useTeamData<{ entries: Entry[] }>(props.client, `/time-entries?month=${props.month}`, (d) =>
    Array.isArray(d.entries),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const entries = list.data?.entries ?? [];
  if (list.error) return <p className="note-bad text-sm">{list.error}</p>;
  if (entries.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" data-testid="time-entries">
      {entries.map((e) => (
        <li key={e.id} className="rounded-2xl bg-white/40 p-3 text-sm" data-testid="time-entry">
          <div className="flex flex-wrap items-center gap-2">
            <b className="flex-1">
              {e.name} · {date(e.clockIn)} {time(e.clockIn)}
              {accuracy(e.inAccuracyM)} – {e.clockOut ? time(e.clockOut) : 'ажил дээр'}
              {accuracy(e.outAccuracyM)}
            </b>
            {e.autoClosed && <span className="pill pill-warn">Автоматаар хаасан</span>}
            {e.correctedAt && <span className="pill">Зассан</span>}
            {e.clockOut && (
              <button type="button" className="btn2 btn-sm" onClick={() => setEditing(editing === e.id ? null : e.id)}>
                Засах
              </button>
            )}
          </div>
          {e.correctionReason && <p className="muted mt-1 text-xs">Засварын шалтгаан: {e.correctionReason}</p>}
          {editing === e.id && e.clockOut && (
            <CorrectForm
              entry={{ ...e, clockOut: e.clockOut }}
              onDone={() => {
                setEditing(null);
                list.reload();
                props.onChanged();
              }}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function CorrectForm(props: { entry: Entry & { clockOut: string }; onDone: () => void }) {
  const { token } = useStaff();
  const [day, setDay] = useState(isoDay(props.entry.clockIn));
  const [from, setFrom] = useState(time(props.entry.clockIn));
  const [to, setTo] = useState(time(props.entry.clockOut));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    try {
      await api(`/time-entries/${props.entry.id}`, {
        token,
        method: 'PATCH',
        body: {
          clockIn: clinicInstant(day, from).toISOString(),
          clockOut: clinicInstant(day, to).toISOString(),
          reason,
        },
      });
      props.onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2" data-testid="time-entry-form">
      <label className="flex flex-col gap-1">
        <span className="muted text-xs">Огноо</span>
        <input className="field" type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Огноо" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="muted text-xs">Ирсэн</span>
        <input
          className="field"
          type="time"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label="Ирсэн цаг"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="muted text-xs">Явсан</span>
        <input
          className="field"
          type="time"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-label="Явсан цаг"
        />
      </label>
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="muted text-xs">Шалтгаан</span>
        <input
          className="field"
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          aria-label="Засварын шалтгаан"
        />
      </label>
      <button type="button" className="btn btn-sm" onClick={() => void save()}>
        Хадгалах
      </button>
      {error && <p className="note-bad w-full text-sm">{error}</p>}
    </div>
  );
}
