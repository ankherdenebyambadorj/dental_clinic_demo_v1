import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Button, ErrorText, Sheet } from '../mobile/ui';
import { PatientSummaryView, type PatientSummary } from '../patients/summary';
import { useDoctor } from './context';
import { useLive } from './useLive';

/** Summary on the record, and "Дараагийн эмчид" note: one per patient, the latest replaces it. */
export function RecordSummary({ patientId }: { patientId: string }) {
  const { change, canChange } = useDoctor();
  const summary = useLive<PatientSummary>(`/patients/${patientId}/summary`);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openEditor = () => {
    setText(summary.data?.nextDoctorNote?.text ?? '');
    setEditing(true);
  };
  const save = async () => {
    setError(null);
    try {
      await change(`/patients/${patientId}/next-doctor-note`, { text: text.trim() }, 'PUT');
      setEditing(false);
      summary.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (!summary.data) return <ErrorText text={summary.error} />;
  return (
    <div className="flex flex-col gap-2">
      <PatientSummaryView summary={summary.data} />
      <Button variant="ghost" disabled={!canChange} onClick={openEditor}>
        Дараагийн эмчид тэмдэглэл
      </Button>
      {editing && (
        <Sheet title="Дараагийн эмчид" onClose={() => setEditing(false)}>
          <div className="flex flex-col gap-3">
            <textarea
              rows={4}
              maxLength={2000}
              aria-label="Дараагийн эмчид"
              className="w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink outline-none"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Жишээ нь: 36-р шүдний суваг дараагийн удаа битүүлнэ"
            />
            <p className="text-xs text-ink-2">Хоосон хадгалвал тэмдэглэл арилна.</p>
            <ErrorText text={error} />
            <Button onClick={() => void save()}>Хадгалах</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
