import { Search, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, Empty, ErrorText } from '../mobile/ui';
import { useDoctor } from './context';
import { PatientRecord } from './PatientRecord';
import { filterPatients } from './schedule';
import type { PatientItem } from './types';

/**
 * Өвчтөн: only the doctor's own patients (the server limits the list). Online the server
 * searches; offline the saved list is searched on the device.
 */
export function PatientsTab({ patientId, onOpen }: { patientId: string | null; onOpen: (id: string | null) => void }) {
  const { data, read, canChange } = useDoctor();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<PatientItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canChange || !query.trim()) return;
    let alive = true;
    const timer = setTimeout(() => {
      read<{ patients: PatientItem[] }>(`/patients?q=${encodeURIComponent(query.trim())}`)
        .then((r) => {
          if (!alive) return;
          setFound(r.patients);
          setError(null);
        })
        .catch(() => alive && setError('Хайж чадсангүй. Хадгалсан жагсаалтаас харуулж байна.'));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, read, canChange]);

  if (patientId) return <PatientRecord patientId={patientId} onBack={() => onOpen(null)} />;

  const list = canChange && query.trim() && found && !error ? found : filterPatients(data.patients, query);
  return (
    <>
      <label className="flex items-center gap-2 rounded-2xl border border-white/40 bg-white/20 px-3 py-2">
        <Search aria-hidden className="h-4 w-4" />
        <input
          type="search"
          className="w-full bg-transparent text-white placeholder-white/70 outline-none"
          placeholder="Нэр эсвэл утас"
          aria-label="Өвчтөн хайх"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <ErrorText text={error} />
      <Card>
        {list.length === 0 ? (
          <Empty text={query.trim() ? 'Олдсонгүй.' : 'Танд бүртгэлтэй өвчтөн алга.'} />
        ) : (
          <ul className="flex flex-col gap-2" data-testid="patient-list">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onOpen(p.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl bg-white/10 px-3 py-2 text-left hover:bg-white/20"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.fullName}</span>
                    <span className="block text-xs text-white/80">{p.phone}</span>
                  </span>
                  {p.allergy.trim() && <TriangleAlert aria-label="Харшилтай" className="h-4 w-4 text-rose-200" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
