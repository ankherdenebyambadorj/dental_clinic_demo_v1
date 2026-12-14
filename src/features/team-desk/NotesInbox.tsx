import { dateTime } from '../../lib/format';
import { useAction, useTeamData, type TeamClient } from './client';

export type StaffNote = {
  id: string;
  patientId: string;
  appointmentId: string | null;
  fileId: string | null;
  body: string;
  createdAt: string;
  readAt: string | null;
  fromName: string;
  toName: string;
  patientName?: string;
};

/** Надад ирсэн тэмдэглэл: unread first; opening the patient is one tap. */
export function NotesInbox(props: { client: TeamClient; onOpenPatient: (id: string) => void }) {
  const list = useTeamData<{ notes: StaffNote[] }>(props.client, '/notes/inbox', (d) => Array.isArray(d.notes));
  const act = useAction(list.reload);
  const notes = list.data?.notes ?? [];
  return (
    <div data-testid="notes-inbox" className="flex flex-col gap-2">
      {(list.error ?? act.error) && <p className="note-bad text-sm">{list.error ?? act.error}</p>}
      {list.data && notes.length === 0 && <p className="muted text-sm">Танд ирсэн тэмдэглэл алга.</p>}
      <ul className="flex flex-col gap-2">
        {notes.map((n) => (
          <li
            key={n.id}
            data-testid="inbox-note"
            className={`rounded-2xl p-3 text-sm ${n.readAt ? 'bg-white/35' : 'border-l-4 border-ink bg-white/60'}`}
          >
            <p>
              <b>{n.patientName}</b> · {n.fromName}
            </p>
            <p className="mt-1 whitespace-pre-line">{n.body}</p>
            <p className="muted mt-1 text-xs">
              {dateTime(n.createdAt)}
              {n.fileId && ' · файл хавсаргасан'}
              {n.readAt && ` · уншсан ${dateTime(n.readAt)}`}
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn2 btn-sm" onClick={() => props.onOpenPatient(n.patientId)}>
                Карт нээх
              </button>
              {!n.readAt && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={act.busy}
                  onClick={() => void act.run(() => props.client.post(`/notes/${n.id}/read`, {}))}
                >
                  Уншсан
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
