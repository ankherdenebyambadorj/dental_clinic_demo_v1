import { time } from '../../lib/format';
import { minutesText, useAction, useTeamData, type TeamClient } from './client';

type State = { open: { clockIn: string } | null; todayMinutes: number };

/** Ирц: one tap in, one tap out. The month's hours feed the doctors' pay. */
export function Clock({ client }: { client: TeamClient }) {
  const state = useTeamData<State>(client, '/clock', (d) => typeof d.todayMinutes === 'number');
  const act = useAction(state.reload);
  const open = state.data?.open ?? null;
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="clock">
      <div className="flex-1">
        <p className="font-bold">{open ? `Ажил дээр · ${time(open.clockIn)}-аас` : 'Ирц бүртгээгүй'}</p>
        <p className="muted text-xs">Өнөөдөр: {minutesText(state.data?.todayMinutes ?? 0)}</p>
      </div>
      <button
        type="button"
        className={open ? 'btn2' : 'btn'}
        disabled={act.busy || !state.data}
        onClick={() => void act.run(() => client.post(open ? '/clock/out' : '/clock/in', {}))}
      >
        {open ? 'Явлаа' : 'Ирлээ'}
      </button>
      {(state.error ?? act.error) && <p className="note-bad w-full text-sm">{state.error ?? act.error}</p>}
    </div>
  );
}
