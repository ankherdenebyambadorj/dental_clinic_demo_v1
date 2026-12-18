import { useEffect, useState } from 'react';
import { time } from '../../lib/format';
import { minutesText, useTeamData, type TeamClient } from './client';
import { clockErrorText, clockWithLocation, takeAutoClockIn } from './clockSession';

type State = { open: { clockIn: string } | null; todayMinutes: number };

/**
 * Ирц: in and out only at the clinic. Right after signing in, an automatic clock-in is tried once;
 * «Ирлээ» / «Явлаа» work by hand. The month's hours feed the doctors' pay.
 */
export function Clock({ client }: { client: TeamClient }) {
  const state = useTeamData<State>(client, '/clock', (d) => typeof d.todayMinutes === 'number');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const open = state.data?.open ?? null;

  const run = async (kind: 'in' | 'out', auto = false) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await clockWithLocation(client, kind);
      if (auto) setDone('Эмнэлэгт ирснийг автоматаар бүртгэлээ.');
      state.reload();
    } catch (err) {
      setError(auto ? `Автомат ирц: ${clockErrorText(err)}` : clockErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const loaded = state.data !== null;
  useEffect(() => {
    // The automatic clock-in starts once, when the first state arrives after signing in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (loaded && !open && takeAutoClockIn()) void run('in', true);
    // `run` is recreated per render; only the first load matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="clock">
      <div className="flex-1">
        <p className="font-bold">{open ? `Ажил дээр · ${time(open.clockIn)}-аас` : 'Ирц бүртгээгүй'}</p>
        <p className="muted text-xs">Өнөөдөр: {minutesText(state.data?.todayMinutes ?? 0)}</p>
      </div>
      <button
        type="button"
        className={open ? 'btn2' : 'btn'}
        disabled={busy || !state.data}
        onClick={() => void run(open ? 'out' : 'in')}
      >
        {busy ? 'Байршил шалгаж байна…' : open ? 'Явлаа' : 'Ирлээ'}
      </button>
      <p className="muted w-full text-xs">Ирц зөвхөн эмнэлэг дээр, байршлаар бүртгэгдэнэ.</p>
      {done && (
        <p className="w-full text-sm font-bold" role="status">
          {done}
        </p>
      )}
      {(state.error ?? error) && (
        <p className="note-bad w-full text-sm" role="alert">
          {state.error ?? error}
        </p>
      )}
    </div>
  );
}
