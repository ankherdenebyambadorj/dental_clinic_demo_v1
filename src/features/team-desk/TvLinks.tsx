import { useState } from 'react';
import { dateTime } from '../../lib/format';
import { useAction, useTeamData, type TeamClient } from './client';

type Link = { id: string; label: string; branchName: string; createdAt: string };
type Branch = { id: string; name: string };

/** Хүлээлгийн ТВ: a link per screen. It is shown once; revoking stops it at once. */
export function TvLinks({ client, myBranchId }: { client: TeamClient; myBranchId: string | null }) {
  const list = useTeamData<{ links: Link[] }>(client, '/tv-links', (d) => Array.isArray(d.links));
  const branches = useTeamData<{ branches: Branch[] }>(client, '/branches', (d) => Array.isArray(d.branches));
  const act = useAction(list.reload);
  const [branchId, setBranch] = useState('');
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const choices = branches.data?.branches ?? [];
  const firstBranch = choices.find((b) => b.id === myBranchId)?.id ?? choices[0]?.id ?? '';
  const create = () =>
    void act.run(async () => {
      const res = await client.post<{ url: string }>('/tv-links', { branchId: branchId || firstBranch, label });
      setCreated(`${window.location.origin}${res.url}`);
      setLabel('');
    });
  return (
    <div className="flex flex-col gap-3" data-testid="tv-links">
      <p className="muted text-sm">
        Хүлээлгийн танхимын зурагтанд нээх холбоос. Өвчтөний зөвхөн нэрийн эхний үсэг харагдана.
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className="field"
          aria-label="Салбар"
          value={branchId || firstBranch}
          onChange={(e) => setBranch(e.target.value)}
        >
          {(branches.data?.branches ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <input
          className="field flex-1"
          aria-label="Дэлгэцийн нэр"
          placeholder="Жишээ нь: Хүлээлгийн танхим"
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button type="button" className="btn" disabled={act.busy || !firstBranch} onClick={create}>
          Холбоос үүсгэх
        </button>
      </div>
      {created && (
        <div className="rounded-2xl bg-white/60 p-3 text-sm" data-testid="tv-created">
          <p className="font-bold">
            Энэ холбоосыг зурагтын хөтөчид нээнэ үү. Дахин харагдахгүй тул одоо хуулж аваарай.
          </p>
          <code className="mt-1 block break-all">{created}</code>
        </div>
      )}
      {(list.error ?? act.error) && <p className="note-bad text-sm">{list.error ?? act.error}</p>}
      <ul className="flex flex-col gap-2">
        {(list.data?.links ?? []).map((l) => (
          <li key={l.id} data-testid="tv-link" className="flex items-center gap-2 rounded-2xl bg-white/40 p-3 text-sm">
            <span className="flex-1">
              <b>{l.label || 'Дэлгэц'}</b>
              <span className="muted block text-xs">
                {l.branchName} · {dateTime(l.createdAt)}
              </span>
            </span>
            <button
              type="button"
              className="btn2 btn-sm"
              disabled={act.busy}
              onClick={() => void act.run(() => client.post(`/tv-links/${l.id}/revoke`, {}))}
            >
              Хүчингүй болгох
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
