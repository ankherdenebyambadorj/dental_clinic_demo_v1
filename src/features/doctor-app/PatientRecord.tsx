import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { date } from '../../lib/format';
import { Button, Card, ErrorText, Segments, Sheet } from '../mobile/ui';
import { AllergyNote } from './AllergyNote';
import { useDoctor } from './context';
import { RecordSummary } from './NextDoctorNote';
import { PhotosPanel } from './PhotosPanel';
import { PlansPanel } from './PlansPanel';
import { STATUS_LABELS } from './schedule';
import { ToothPanel } from './ToothPanel';
import type { HistoryItem, PatientItem } from './types';
import { useLive } from './useLive';
import { VisitSheet } from './VisitSheet';
import { StatusPill } from '../shell/StatusPill';

type Part = 'teeth' | 'visits' | 'plans' | 'photos';
const PARTS: { value: Part; label: string }[] = [
  { value: 'teeth', label: 'Шүд' },
  { value: 'visits', label: 'Үзлэг' },
  { value: 'plans', label: 'Төлөвлөгөө' },
  { value: 'photos', label: 'Зураг' },
];

/** One own patient: allergy, tooth chart, visits with notes, treatment plan and photos. Needs the internet. */
export function PatientRecord({ patientId, onBack }: { patientId: string; onBack: () => void }) {
  const { canChange } = useDoctor();
  const patient = useLive<{ patient: PatientItem }>(`/patients/${patientId}`);
  const [part, setPart] = useState<Part>('teeth');
  const p = patient.data?.patient;

  return (
    <>
      <button type="button" onClick={onBack} className="flex items-center gap-1 self-start text-sm hover:underline">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Жагсаалт
      </button>
      {!canChange && <Card>Өвчтөний карт интернэттэй үед л нээгдэнэ.</Card>}
      <ErrorText text={canChange ? patient.error : null} />
      {p && (
        <>
          <Card testId="patient-record">
            <p className="text-xl font-extrabold">{p.fullName}</p>
            <p className="mb-3 text-sm text-ink-2">
              {p.phone}
              {p.birthDate ? ` · ${date(p.birthDate)}` : ''}
            </p>
            <AllergyEditor patient={p} onSaved={patient.reload} />
          </Card>
          <Card>
            <RecordSummary patientId={p.id} />
          </Card>
          <Segments value={part} options={PARTS} onChange={setPart} />
          {part === 'teeth' && <ToothPanel patientId={p.id} />}
          {part === 'visits' && <VisitsPanel patientId={p.id} />}
          {part === 'plans' && <PlansPanel patientId={p.id} />}
          {part === 'photos' && <PhotosPanel patientId={p.id} />}
        </>
      )}
    </>
  );
}

function AllergyEditor({ patient, onSaved }: { patient: PatientItem; onSaved: () => void }) {
  const { change, canChange, reload } = useDoctor();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(patient.allergy);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    try {
      await change(`/patients/${patient.id}`, { allergy: text.trim() }, 'PATCH');
      setEditing(false);
      onSaved();
      void reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <div className="flex flex-col gap-2">
      {patient.allergy.trim() ? (
        <AllergyNote allergy={patient.allergy} />
      ) : (
        <p className="text-sm text-ink-2">Харшил бүртгэгдээгүй.</p>
      )}
      <Button variant="ghost" disabled={!canChange} onClick={() => setEditing(true)}>
        Харшил засах
      </Button>
      {editing && (
        <Sheet title="Харшил" onClose={() => setEditing(false)}>
          <div className="flex flex-col gap-3">
            <textarea
              rows={3}
              aria-label="Харшил"
              className="w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink outline-none"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Жишээ нь: Пенициллин, лидокаин"
            />
            <ErrorText text={error} />
            <Button onClick={() => void save()}>Хадгалах</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Own appointments with this patient; a visit opens its notes. */
function VisitsPanel({ patientId }: { patientId: string }) {
  const history = useLive<{ appointments: HistoryItem[] }>(`/patients/${patientId}/history`);
  const [visitId, setVisitId] = useState<string | null>(null);
  const items = history.data?.appointments.filter((a) => a.status !== 'cancelled') ?? [];
  return (
    <Card>
      <ErrorText text={history.error} />
      {history.data && items.length === 0 && <p className="text-ink-2">Үзлэг алга.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              disabled={!a.visitId}
              onClick={() => a.visitId && setVisitId(a.visitId)}
              className="flex w-full justify-between gap-2 rounded-2xl bg-white/40 px-3 py-2 text-left enabled:hover:bg-white/50"
            >
              <span>
                <span className="block font-bold">{date(a.startsAt)}</span>
                <span className="text-xs text-ink-2">{a.serviceName}</span>
              </span>
              <StatusPill status={a.status} labels={STATUS_LABELS} />
            </button>
          </li>
        ))}
      </ul>
      {visitId && (
        <VisitSheet
          visitId={visitId}
          onClose={() => {
            setVisitId(null);
            history.reload();
          }}
        />
      )}
    </Card>
  );
}
