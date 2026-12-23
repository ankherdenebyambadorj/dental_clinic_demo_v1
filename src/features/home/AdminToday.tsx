import { time } from '../../lib/format';
import type { DayAppointment } from '../../lib/types';
import { Card, Empty } from '../shell/ui';
import { rightNow, roomLabel, seenToday } from './adminDay';

/** Admin only, read only: who is being seen right now. */
export function RightNowCard({ appts }: { appts: DayAppointment[] }) {
  const now = rightNow(appts);
  return (
    <Card title="Яг одоо" testId="right-now" actions={<span className="pill">Зөвхөн харах</span>}>
      {now.length === 0 && <Empty>Одоо үзлэг явагдаагүй байна.</Empty>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {now.map((a) => (
          <li key={a.id} className="glass-item flex flex-col gap-1 p-3" data-testid="right-now-item">
            <span className="font-extrabold">{a.doctorName}</span>
            <span>{a.patientName}</span>
            <span className="text-sm text-ink-2">
              {a.serviceName} · {roomLabel(a.roomName)} · эхэлсэн {time(a.visitStartedAt ?? a.startsAt)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Admin only: who saw whom today, when and where. */
export function SeenTodayCard({ appts }: { appts: DayAppointment[] }) {
  const seen = seenToday(appts);
  return (
    <Card title="Өнөөдөр үзсэн" testId="seen-today">
      {seen.length === 0 && <Empty>Өнөөдөр үзлэг эхлээгүй байна.</Empty>}
      <ul className="flex flex-col gap-2">
        {seen.map((a) => (
          <li key={a.id} className="glass-item flex flex-wrap items-center gap-3 px-3.5 py-2" data-testid="seen-item">
            <span className="w-24 font-extrabold tabular-nums">
              {time(a.visitStartedAt ?? a.startsAt)}–{a.visitFinishedAt ? time(a.visitFinishedAt) : '…'}
            </span>
            <span className="min-w-40 flex-1">
              <span className="block font-bold">{a.patientName}</span>
              <span className="block text-sm text-ink-2">
                {a.doctorName} · {roomLabel(a.roomName)} · {a.serviceName}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
