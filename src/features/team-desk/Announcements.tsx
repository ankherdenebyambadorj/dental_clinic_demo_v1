import { Pin } from 'lucide-react';
import { useState } from 'react';
import { dateTime } from '../../lib/format';
import { useAction, useTeamData, type TeamClient } from './client';

type Announcement = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  readByMe: boolean;
  readCount: number;
  readers?: { name: string; readAt: string }[];
};
type List = { staffCount: number; items: Announcement[] };

/** Мэдэгдэл: the admin posts to every staff member; everyone marks it read; pinned ones stay on top. */
export function Announcements({ client, isAdmin }: { client: TeamClient; isAdmin: boolean }) {
  const list = useTeamData<List>(client, '/announcements', (d) => Array.isArray(d.items));
  const act = useAction(list.reload);
  const items = list.data?.items ?? [];
  return (
    <div className="flex flex-col gap-3" data-testid="announcements">
      {isAdmin && <NewAnnouncement client={client} onDone={list.reload} />}
      {(list.error ?? act.error) && <p className="note-bad text-sm">{list.error ?? act.error}</p>}
      {list.data && items.length === 0 && <p className="muted text-sm">Мэдэгдэл алга.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((a) => (
          <li
            key={a.id}
            data-testid="announcement"
            data-read={a.readByMe ? '1' : undefined}
            className={`rounded-2xl p-3 ${a.readByMe ? 'bg-white/35' : 'border-l-4 border-ink bg-white/60'}`}
          >
            <div className="flex items-start gap-2">
              {a.pinned && <Pin aria-label="Тогтоосон" className="mt-0.5 h-4 w-4 shrink-0" />}
              <div className="flex-1">
                <b>{a.title}</b>
                <p className="mt-1 text-sm whitespace-pre-line">{a.body}</p>
                <p className="muted mt-1 text-xs">
                  {dateTime(a.createdAt)} · {a.readCount}/{list.data?.staffCount ?? 0} уншсан
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {!a.readByMe && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={act.busy}
                  onClick={() => void act.run(() => client.post(`/announcements/${a.id}/read`, {}))}
                >
                  Уншсан
                </button>
              )}
              {isAdmin && (
                <>
                  <button
                    type="button"
                    className="btn2 btn-sm"
                    disabled={act.busy}
                    onClick={() => void act.run(() => client.post(`/announcements/${a.id}/pin`, { pinned: !a.pinned }))}
                  >
                    {a.pinned ? 'Тогтоолтыг авах' : 'Дээр тогтоох'}
                  </button>
                  <button
                    type="button"
                    className="btn2 btn-sm"
                    disabled={act.busy}
                    onClick={() => void act.run(() => client.post(`/announcements/${a.id}/remove`, {}))}
                  >
                    Хасах
                  </button>
                </>
              )}
            </div>
            {a.readers && a.readers.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer font-bold">Уншсан хүмүүс</summary>
                <ul className="mt-1">
                  {a.readers.map((r) => (
                    <li key={r.name + r.readAt}>
                      {r.name} · {dateTime(r.readAt)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewAnnouncement({ client, onDone }: { client: TeamClient; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const act = useAction(onDone);
  const send = async () => {
    const ok = await act.run(() => client.post('/announcements', { title, body, pinned }));
    if (ok) {
      setTitle('');
      setBody('');
      setPinned(false);
    }
  };
  return (
    <form
      className="flex flex-col gap-2 rounded-2xl bg-white/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <input
        className="field"
        aria-label="Мэдэгдлийн гарчиг"
        placeholder="Гарчиг"
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className="field min-h-20"
        aria-label="Мэдэгдлийн текст"
        placeholder="Бүх ажилтанд хүрэх мэдэгдэл"
        value={body}
        maxLength={4000}
        onChange={(e) => setBody(e.target.value)}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        Дээр тогтоох
      </label>
      {act.error && <p className="note-bad text-sm">{act.error}</p>}
      <button type="submit" className="btn self-start" disabled={act.busy}>
        Мэдэгдэл илгээх
      </button>
    </form>
  );
}
