import { useState } from 'react';
import { date, isoDay, weekdayShort } from '../../lib/format';
import { useAction, useTeamData, type TeamClient } from './client';
import { REQUEST_KIND, REQUEST_STATUS, statusPill } from './labels';

type Day = {
  date: string;
  off: boolean;
  hours: [string, string] | null;
  request: { kind: string; status: string } | null;
};
type Request = { id: string; kind: string; workDate: string; reason: string; status: string; decideNote: string };
/** branchId is looked up in the staff directory when the app does not know it (the doctor app). */
type TeamMe = { id: string; role: string; branchId?: string | null };
type Member = { id: string; fullName: string; role: string; branchId: string | null };

/** Миний хуваарь: the next two weeks, a leave or swap request, and my requests. */
export function MySchedule(props: { client: TeamClient; me: TeamMe }) {
  const { client } = props;
  const days = useTeamData<{ days: Day[] }>(client, '/staff-schedule/mine', (d) => Array.isArray(d.days));
  const mine = useTeamData<{ requests: Request[] }>(client, '/staff-requests/mine', (d) => Array.isArray(d.requests));
  const reload = () => {
    days.reload();
    mine.reload();
  };
  const act = useAction(reload);
  return (
    <div className="flex flex-col gap-4" data-testid="my-schedule">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {(days.data?.days ?? []).map((d) => (
          <li
            key={d.date}
            data-testid="schedule-day"
            data-off={d.off ? '1' : undefined}
            className={`rounded-2xl p-2 text-center text-sm ${d.off ? 'bg-white/25' : 'bg-white/55'}`}
          >
            <b>
              {weekdayShort(d.date)} {d.date.slice(5).replace('-', '.')}
            </b>
            <span className="block">{d.hours ? `${d.hours[0]}–${d.hours[1]} ажиллана` : 'Амралт'}</span>
            {d.request && (
              <span className={`${statusPill(d.request.status)} mt-1 text-[11px]`}>
                {REQUEST_KIND[d.request.kind]}: {REQUEST_STATUS[d.request.status]}
              </span>
            )}
          </li>
        ))}
      </ul>
      {days.error && <p className="note-bad text-sm">{days.error}</p>}
      <RequestForm client={client} me={props.me} onDone={reload} />
      <div>
        <h3 className="mb-2 font-extrabold">Миний хүсэлтүүд</h3>
        {act.error && <p className="note-bad text-sm">{act.error}</p>}
        {mine.data && mine.data.requests.length === 0 && <p className="muted text-sm">Хүсэлт алга.</p>}
        <ul className="flex flex-col gap-2">
          {(mine.data?.requests ?? []).map((r) => (
            <li
              key={r.id}
              data-testid="my-request"
              className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/40 p-3 text-sm"
            >
              <span className="flex-1">
                <b>
                  {REQUEST_KIND[r.kind]} · {date(r.workDate)}
                </b>
                <span className="muted block text-xs">
                  {r.reason}
                  {r.decideNote && ` · ${r.decideNote}`}
                </span>
              </span>
              <span className={statusPill(r.status)}>{REQUEST_STATUS[r.status]}</span>
              {r.status === 'pending' && (
                <button
                  type="button"
                  className="btn2 btn-sm"
                  disabled={act.busy}
                  onClick={() => void act.run(() => client.post(`/staff-requests/${r.id}/cancel`, {}))}
                >
                  Цуцлах
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RequestForm(props: { client: TeamClient; me: TeamMe; onDone: () => void }) {
  const { client, me } = props;
  const isDoctor = me.role === 'doctor';
  const team = useTeamData<{ staff: Member[] }>(client, isDoctor ? '/staff-directory' : null, (d) =>
    Array.isArray(d.staff),
  );
  const list = team.data?.staff ?? [];
  const myBranch = me.branchId ?? list.find((s) => s.id === me.id)?.branchId ?? null;
  const others = list.filter((s) => s.role === 'doctor' && s.id !== me.id && s.branchId === myBranch);
  const [kind, setKind] = useState<'leave' | 'swap'>('leave');
  const [workDate, setWorkDate] = useState('');
  const [swapStaffId, setSwapStaffId] = useState('');
  const [reason, setReason] = useState('');
  const act = useAction(props.onDone);
  const send = async () => {
    const body = { kind, workDate, reason, swapStaffId: kind === 'swap' ? swapStaffId || null : null };
    if (await act.run(() => client.post('/staff-requests', body))) {
      setWorkDate('');
      setReason('');
    }
  };
  return (
    <form
      data-testid="request-form"
      className="flex flex-col gap-2 rounded-2xl bg-white/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <h3 className="font-extrabold">Чөлөө, ээлж солих хүсэлт</h3>
      {isDoctor && (
        <div className="flex gap-2" role="radiogroup" aria-label="Хүсэлтийн төрөл">
          {(['leave', 'swap'] as const).map((k) => (
            <label key={k} className="flex items-center gap-1 text-sm">
              <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
              {REQUEST_KIND[k]}
            </label>
          ))}
        </div>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="muted">Өдөр</span>
        <input
          className="field"
          type="date"
          min={isoDay()}
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
        />
      </label>
      {kind === 'swap' && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="muted">Орлох эмч</span>
          <select className="field" value={swapStaffId} onChange={(e) => setSwapStaffId(e.target.value)}>
            <option value="">Сонгоно уу</option>
            {others.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="muted">Шалтгаан</span>
        <input
          className="field"
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Жишээ нь: гэр бүлийн ажил"
        />
      </label>
      {act.error && <p className="note-bad text-sm">{act.error}</p>}
      <button type="submit" className="btn self-start" disabled={act.busy}>
        Хүсэлт илгээх
      </button>
    </form>
  );
}
