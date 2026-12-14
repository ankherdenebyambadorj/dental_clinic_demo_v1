import { FileDown } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../lib/api';
import { Button, ErrorText, Segments, Sheet } from '../mobile/ui';
import { usePatient } from './context';

type Purpose = 'insurance' | 'employer';

/** "Тодорхойлолт": a PDF letter about one finished visit, for insurance or an employer. */
export function LetterButton({ visitId, label }: { visitId: string; label: string }) {
  const { download, canChange } = usePatient();
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState<Purpose>('insurance');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await download(`/me/reference-letter.pdf?visitId=${visitId}&purpose=${purpose}`, 'todorkhoilolt.pdf');
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Татаж чадсангүй. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="ghost" className="mt-3 w-full" disabled={!canChange} onClick={() => setOpen(true)}>
        <FileDown aria-hidden className="h-4 w-4" />
        Тодорхойлолт (PDF)
      </Button>
      {open && (
        <Sheet title="Тодорхойлолт" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3">
            <p className="text-sm">{label}</p>
            <p className="text-sm text-ink-2">
              Эмнэлгийн бүртгэлд байгаа үзлэгийн огноо, үйлчилгээ, эмчийн нэрийг л оруулна.
            </p>
            <Segments
              value={purpose}
              onChange={setPurpose}
              options={[
                { value: 'insurance', label: 'Даатгалд' },
                { value: 'employer', label: 'Ажил олгогчид' },
              ]}
            />
            <ErrorText text={error} />
            <Button disabled={busy} onClick={() => void save()}>
              PDF татах
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
