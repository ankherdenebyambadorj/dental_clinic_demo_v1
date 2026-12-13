import { useState } from 'react';
import { api } from '../../lib/api';
import { Button } from '../shell/ui';

export type SimilarPatient = { id: string; fullName: string; phone: string };

/**
 * Looks for a likely duplicate before a new patient is saved. The server refuses a likely
 * duplicate without `confirmDuplicate`, so the warning is shown first and nothing is lost.
 */
export function useDuplicateCheck(token: string) {
  const [similar, setSimilar] = useState<SimilarPatient[]>([]);
  const check = async (fullName: string, phone: string): Promise<boolean> => {
    const q = new URLSearchParams({ fullName, phone });
    const res = await api<{ patients: SimilarPatient[] }>(`/patients/similar?${q}`, { token });
    setSimilar(res.patients);
    return res.patients.length > 0;
  };
  return { similar, check, clear: () => setSimilar([]) };
}

export function DuplicateWarning(props: {
  similar: SimilarPatient[];
  onPick: (p: SimilarPatient) => void;
  onSaveNew: () => void;
}) {
  return (
    <div className="rounded-2xl bg-warn-bg p-3 text-warn-fg" role="alert" data-testid="duplicate-warning">
      <p className="font-extrabold">Төстэй өвчтөн бүртгэлтэй байна. Энэ хүн мөн үү?</p>
      <ul className="mt-2 flex flex-col gap-2">
        {props.similar.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {p.fullName} · {p.phone}
            </span>
            <Button size="sm" variant="ghost" onClick={() => props.onPick(p)}>
              Энэ мөн
            </Button>
          </li>
        ))}
      </ul>
      <Button className="mt-3" size="sm" onClick={props.onSaveNew}>
        Шинэ өвчтөн гэж хадгалах
      </Button>
    </div>
  );
}
