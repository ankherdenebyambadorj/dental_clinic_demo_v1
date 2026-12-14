import { useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { useNow } from '../../lib/useNow';

type Item = { initials: string; time: string; room: string | null; status: 'confirmed' | 'arrived' | 'in_treatment' };
type Queue = { branchName: string; items: Item[] };

const STATUS: Record<Item['status'], string> = {
  in_treatment: 'Эмчилгээнд',
  arrived: 'Хүлээж байна',
  confirmed: 'Ирэх',
};
const REFRESH_MS = 20_000;

/** /tv/<token>: the waiting room screen. Initials only; refreshes every 20 seconds. */
export function TvPage({ token, clinicName }: { token: string; clinicName: string }) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const now = useNow(30_000);

  useEffect(() => {
    if (gone) return;
    let alive = true;
    const load = () =>
      api<Queue>(`/public/tv/${encodeURIComponent(token)}`)
        .then((q) => {
          if (!alive) return;
          setQueue(q && Array.isArray(q.items) ? q : null);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!alive) return;
          if (err instanceof ApiError && err.status === 404) setGone(true);
          setError(errorMessage(err));
        });
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token, gone]);

  const groups: Item['status'][] = ['in_treatment', 'arrived', 'confirmed'];
  return (
    <main className="tv-screen min-h-screen p-8 text-ink" data-testid="tv-screen">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-extrabold">{clinicName}</h1>
          {queue && <p className="muted text-xl">{queue.branchName}</p>}
        </div>
        <p className="text-5xl font-extrabold tabular-nums">
          {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ulaanbaatar' })}
        </p>
      </header>
      {gone ? (
        <p role="alert" className="glass-card text-2xl font-bold">
          {error}
        </p>
      ) : (
        <>
          {error && <p className="note-bad mb-4 text-xl">{error}</p>}
          <div className="grid gap-6 lg:grid-cols-3">
            {groups.map((g) => {
              const items = (queue?.items ?? []).filter((i) => i.status === g);
              return (
                <section key={g} className="glass-card" data-testid={`tv-${g}`}>
                  <h2 className="mb-4 text-2xl font-extrabold">{STATUS[g]}</h2>
                  {items.length === 0 && <p className="muted text-xl">—</p>}
                  <ul className="flex flex-col gap-3">
                    {items.map((i) => (
                      <li
                        key={`${i.time}-${i.initials}-${i.room ?? ''}`}
                        className="flex items-center justify-between rounded-2xl bg-white/55 px-5 py-4 text-3xl font-extrabold"
                      >
                        <span>{i.initials}</span>
                        <span className="text-2xl tabular-nums">
                          {i.time}
                          {i.room && <span className="muted ml-3 text-xl">{i.room}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
