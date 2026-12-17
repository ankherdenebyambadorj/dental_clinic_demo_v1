import { useState } from 'react';
import { date, isoDay } from '../../lib/format';
import { minutesText, useAction, useTeamData, type TeamClient } from './client';
import { REQUEST_KIND, REQUEST_STATUS, statusPill } from './labels';
import { TimeEntries } from './TimeEntries';

type Request = {
  id: string;
  kind: string;
  workDate: string;
  reason: string;
  status: string;
  staffName: string;
  swapStaffName: string | null;
  decideNote: string;
};
type Row = { staffId: string; name: string; role: string; minutes: number; days: number };

/** Admin: approve or reject leave and swaps; approving closes that doctor's slots for the day. */
export function RequestsAdmin({ client }: { client: TeamClient }) {
  const list = useTeamData<{ requests: Request[] }>(client, '/staff-requests', (d) => Array.isArray(d.requests));
  const act = useAction(list.reload);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const rows = list.data?.requests ?? [];
  const decide = (id: string, approve: boolean) =>
    void act.run(() => client.post(`/staff-requests/${id}/decide`, { approve, note: notes[id] ?? '' }));
  return (
    <div className="flex flex-col gap-2" data-testid="requests-admin">
      {(list.error ?? act.error) && <p className="note-bad text-sm">{list.error ?? act.error}</p>}
      {list.data && rows.length === 0 && <p className="muted text-sm">Хүсэлт алга.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} data-testid="staff-request" className="rounded-2xl bg-white/40 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1">
                <b>
                  {r.staffName} · {REQUEST_KIND[r.kind]} · {date(r.workDate)}
                </b>
                <span className="muted block text-xs">
                  {r.swapStaffName && `Орлох: ${r.swapStaffName} · `}
                  {r.reason}
                  {r.decideNote && ` · ${r.decideNote}`}
                </span>
              </span>
              <span className={statusPill(r.status)}>{REQUEST_STATUS[r.status]}</span>
            </div>
            {r.status === 'pending' && (
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  className="field min-w-48 flex-1"
                  aria-label="Шийдвэрийн тайлбар"
                  placeholder="Тайлбар (заавал биш)"
                  value={notes[r.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                />
                <button type="button" className="btn btn-sm" disabled={act.busy} onClick={() => decide(r.id, true)}>
                  Зөвшөөрөх
                </button>
                <button type="button" className="btn2 btn-sm" disabled={act.busy} onClick={() => decide(r.id, false)}>
                  Татгалзах
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const thisMonth = () => isoDay().slice(0, 7);

/** Admin: hours on the clock per person for a month. */
export function Timesheet({ client }: { client: TeamClient }) {
  const [month, setMonth] = useState(thisMonth);
  const data = useTeamData<{ rows: Row[] }>(client, `/time-entries/summary?month=${month}`, (d) =>
    Array.isArray(d.rows),
  );
  const rows = data.data?.rows ?? [];
  return (
    <div className="flex flex-col gap-2" data-testid="timesheet">
      <label className="flex items-center gap-2 text-sm">
        <span className="muted">Сар</span>
        <input
          className="field"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </label>
      {data.error && <p className="note-bad text-sm">{data.error}</p>}
      {data.data && rows.length === 0 && <p className="muted text-sm">Энэ сард ирц бүртгэгдээгүй.</p>}
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.staffId} className="border-b border-white/50">
              <td className="py-2 font-bold">{r.name}</td>
              <td className="py-2">{r.days} өдөр</td>
              <td className="py-2 text-right">{minutesText(r.minutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <TimeEntries client={client} month={month} onChanged={data.reload} />
    </div>
  );
}
