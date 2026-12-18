import { useEffect, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { Button, ErrorText, Sheet } from '../mobile/ui';
import { AllergyNote } from './AllergyNote';
import { useDoctor } from './context';
import { NoteTemplateButtons } from './NoteTemplateButtons';
import { PrescriptionPanel } from './PrescriptionPanel';
import type { VisitDetail } from './types';

const textArea =
  'w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink placeholder-ink-3 outline-none focus:border-white disabled:opacity-60';

/**
 * One visit: the internal note (staff only) and the advice for the patient, kept apart.
 * Round 2: reception finishes the treatment and takes the payment, so there is no finish button here.
 */
export function VisitSheet({ visitId, onClose }: { visitId: string; onClose: () => void }) {
  const { read, change, canChange } = useDoctor();
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [note, setNote] = useState('');
  const [advice, setAdvice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    read<VisitDetail>(`/visits/${visitId}`)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setNote(d.visit.internalNote);
        setAdvice(d.visit.patientAdvice);
      })
      .catch((err: unknown) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [visitId, read]);

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await change(`/visits/${visitId}/note`, { note, advice }, 'PATCH');
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const open = detail?.visit.status === 'in_progress';
  return (
    <Sheet title="Үзлэг" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <ErrorText text={error} />
        {!detail && !error && <p className="text-ink-2">Ачаалж байна…</p>}
        {detail && (
          <>
            <div>
              <p className="text-lg font-extrabold">{detail.patient.fullName}</p>
              <p className="text-sm text-ink-2">{detail.serviceName}</p>
            </div>
            <AllergyNote allergy={detail.patient.allergy} />
            <label className="flex flex-col gap-1 text-sm">
              Дотоод тэмдэглэл (өвчтөнд харагдахгүй)
              <textarea
                rows={4}
                className={textArea}
                value={note}
                disabled={!canChange}
                onChange={(e) => {
                  setNote(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <NoteTemplateButtons
              serviceId={detail.serviceId}
              template={detail.noteTemplate}
              note={note}
              onInsert={(text) => {
                setNote(text);
                setSaved(false);
              }}
              onTemplateSaved={(noteTemplate) => setDetail({ ...detail, noteTemplate })}
            />
            <label className="flex flex-col gap-1 text-sm">
              Өвчтөнд өгөх зөвлөгөө (өвчтөний апп-д харагдана)
              <textarea
                rows={3}
                className={textArea}
                value={advice}
                disabled={!canChange}
                onChange={(e) => {
                  setAdvice(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            {saved && (
              <p role="status" className="text-sm">
                Хадгаллаа
              </p>
            )}
            <Button variant="ghost" disabled={!canChange || busy} onClick={() => void save()}>
              Хадгалах
            </Button>
            {open && (
              <p className="text-center text-xs text-ink-2" data-testid="finish-by-reception">
                Эмчилгээг ресепшн дуусгаж, төлбөр авна.
              </p>
            )}
            <PrescriptionPanel visitId={visitId} />
          </>
        )}
      </div>
    </Sheet>
  );
}
