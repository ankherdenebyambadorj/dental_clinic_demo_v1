import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { PatientSummaryView, type PatientSummary } from './summary';

/** Patient record: last visit, next step and the "Дараагийн эмчид" note (doctors and admin write it). */
export function SummaryCard({ patientId }: { patientId: string }) {
  const { token, me } = useStaff();
  const toast = useToast();
  const summary = useApi<PatientSummary>(`/patients/${patientId}/summary`, token);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const canWrite = me.role !== 'reception';

  const save = async () => {
    setError(null);
    try {
      await api(`/patients/${patientId}/next-doctor-note`, { token, method: 'PUT', body: { text: text.trim() } });
      toast('Хадгаллаа');
      setEditing(false);
      summary.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card
      title="Товч"
      testId="patient-summary-card"
      actions={
        canWrite && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setText(summary.data?.nextDoctorNote?.text ?? '');
              setEditing(true);
            }}
          >
            Дараагийн эмчид
          </Button>
        )
      }
    >
      <ErrorText>{summary.error}</ErrorText>
      {summary.data && <PatientSummaryView summary={summary.data} />}
      {editing && (
        <Dialog title="Дараагийн эмчид тэмдэглэл" onClose={() => setEditing(false)}>
          <textarea
            rows={4}
            maxLength={2000}
            aria-label="Дараагийн эмчид"
            className="field w-full"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Жишээ нь: 36-р шүдний суваг дараагийн удаа битүүлнэ"
          />
          <p className="mt-1 text-xs text-ink-2">Хоосон хадгалвал тэмдэглэл арилна.</p>
          <ErrorText>{error}</ErrorText>
          <div className="mt-3 flex justify-end">
            <Button onClick={() => void save()}>Хадгалах</Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
