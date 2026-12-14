import { useState } from 'react';
import { dateTime } from '../../lib/format';
import { useAction, useTeamData, type TeamClient } from './client';
import type { StaffNote } from './NotesInbox';

type Member = { id: string; fullName: string; role: string };
const ROLE: Record<string, string> = { admin: 'Админ', reception: 'Ресепшн', doctor: 'Эмч' };

/** Тэмдэглэл on a patient: addressed to one named staff member, optionally tied to a visit or a file. */
export function PatientNotes(props: {
  client: TeamClient;
  patientId: string;
  meId: string;
  appointments: { id: string; label: string }[];
}) {
  const { client, patientId } = props;
  const list = useTeamData<{ notes: StaffNote[] }>(client, `/patients/${patientId}/notes`, (d) =>
    Array.isArray(d.notes),
  );
  const fileList = useTeamData<{ files: { id: string; originalName: string }[] }>(
    client,
    `/patients/${patientId}/files`,
    (d) => Array.isArray(d.files),
  );
  const team = useTeamData<{ staff: Member[] }>(client, '/staff-directory', (d) => Array.isArray(d.staff));
  const [toStaffId, setTo] = useState('');
  const [body, setBody] = useState('');
  const [appointmentId, setAppointment] = useState('');
  const [fileId, setFile] = useState('');
  const act = useAction(list.reload);
  const send = async () => {
    const ok = await act.run(() =>
      client.post(`/patients/${patientId}/notes`, {
        toStaffId,
        body,
        appointmentId: appointmentId || null,
        fileId: fileId || null,
      }),
    );
    if (ok) {
      setBody('');
      setFile('');
    }
  };
  const staff = (team.data?.staff ?? []).filter((s) => s.id !== props.meId);
  return (
    <div className="flex flex-col gap-3" data-testid="patient-notes">
      <form
        className="flex flex-col gap-2 rounded-2xl bg-white/30 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <select className="field" aria-label="Хэнд" value={toStaffId} onChange={(e) => setTo(e.target.value)}>
          <option value="">Хэнд хаягласан бэ?</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.fullName} ({ROLE[s.role] ?? s.role})
            </option>
          ))}
        </select>
        <textarea
          className="field min-h-20"
          aria-label="Тэмдэглэл"
          placeholder="Жишээ нь: дараагийн үзлэгт рентген дахин авах"
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <select
            className="field"
            aria-label="Цаг"
            value={appointmentId}
            onChange={(e) => setAppointment(e.target.value)}
          >
            <option value="">Цагтай холбохгүй</option>
            {props.appointments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
          <select className="field" aria-label="Файл" value={fileId} onChange={(e) => setFile(e.target.value)}>
            <option value="">Файл хавсаргахгүй</option>
            {(fileList.data?.files ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.originalName}
              </option>
            ))}
          </select>
        </div>
        {act.error && <p className="note-bad text-sm">{act.error}</p>}
        <button type="submit" className="btn self-start" disabled={act.busy}>
          Тэмдэглэл үлдээх
        </button>
      </form>
      {list.error && <p className="note-bad text-sm">{list.error}</p>}
      {list.data && list.data.notes.length === 0 && <p className="muted text-sm">Тэмдэглэл алга.</p>}
      <ul className="flex flex-col gap-2">
        {(list.data?.notes ?? []).map((n) => (
          <li key={n.id} data-testid="patient-note" className="rounded-2xl bg-white/40 p-3 text-sm">
            <p>
              <b>{n.fromName}</b> → <b>{n.toName}</b>
            </p>
            <p className="mt-1 whitespace-pre-line">{n.body}</p>
            <p className="muted mt-1 text-xs">
              {dateTime(n.createdAt)}
              {n.fileId && ' · файл хавсаргасан'} · {n.readAt ? `уншсан ${dateTime(n.readAt)}` : 'уншаагүй'}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
