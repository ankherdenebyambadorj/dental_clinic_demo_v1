import { useEffect, useState } from 'react';
import { ApiError, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { Button, ErrorText, Sheet } from '../mobile/ui';
import { AllergyNote } from './AllergyNote';
import { useDoctor } from './context';
import type { VisitDetail } from './types';

const textArea =
  'w-full rounded-2xl border border-white/40 bg-white/20 px-3 py-2 text-white placeholder-white/60 outline-none focus:border-white disabled:opacity-60';

/**
 * One visit: the internal note (staff only) and the advice for the patient, kept apart.
 * While the visit is open, "Дуусгах" shows what finishing will do and asks to confirm.
 */
export function VisitSheet({ visitId, onClose }: { visitId: string; onClose: () => void }) {
  const { read, change, canChange, reload } = useDoctor();
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [note, setNote] = useState('');
  const [advice, setAdvice] = useState('');
  const [confirming, setConfirming] = useState(false);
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

  const finish = async () => {
    setError(null);
    setBusy(true);
    try {
      await change(`/visits/${visitId}/finish`, { note, advice });
    } catch (err) {
      // A repeated tap or a retry after a lost answer: the visit is already finished once.
      if (!(err instanceof ApiError && err.code === 'already_done')) {
        setBusy(false);
        return setError(errorMessage(err));
      }
    }
    await reload();
    onClose();
  };

  const open = detail?.visit.status === 'in_progress';
  return (
    <Sheet title={confirming ? 'Үзлэг дуусгах' : 'Үзлэг'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <ErrorText text={error} />
        {!detail && !error && <p className="text-white/80">Ачаалж байна…</p>}
        {detail && !confirming && (
          <>
            <div>
              <p className="text-lg font-semibold">{detail.patient.fullName}</p>
              <p className="text-sm text-white/80">{detail.serviceName}</p>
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
              <Button disabled={!canChange || busy} onClick={() => setConfirming(true)}>
                Дуусгах
              </Button>
            )}
          </>
        )}
        {detail && confirming && (
          <FinishConfirm
            detail={detail}
            busy={busy || !canChange}
            onBack={() => setConfirming(false)}
            onConfirm={() => void finish()}
          />
        )}
      </div>
    </Sheet>
  );
}

/** What finishing does: these materials leave the stock and this invoice is made. */
function FinishConfirm(props: { detail: VisitDetail; busy: boolean; onBack: () => void; onConfirm: () => void }) {
  const { materials, invoiceTotal } = props.detail.finish;
  return (
    <div className="flex flex-col gap-3" data-testid="finish-confirm">
      <p>
        <span className="font-semibold">{props.detail.patient.fullName}</span> · {props.detail.serviceName}
      </p>
      <div>
        <h3 className="mb-1 text-sm text-white/80">Ашиглах материал</h3>
        {materials.length === 0 ? (
          <p className="text-sm">Материал хасагдахгүй.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {materials.map((m) => (
              <li key={m.id} className="flex justify-between gap-2">
                <span>{m.name}</span>
                <span>
                  {m.qty} {m.unit}
                  {m.stock < m.qty && <span className="ml-1 text-amber-200">(үлдэгдэл {m.stock})</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between rounded-2xl bg-white/15 px-4 py-3">
        <span>Нэхэмжлэх</span>
        <span className="text-lg font-semibold" data-testid="invoice-total">
          {invoiceTotal > 0 ? money(invoiceTotal) : 'Үүсэхгүй (үнэгүй)'}
        </span>
      </div>
      <Button disabled={props.busy} onClick={props.onConfirm}>
        Батлаад дуусгах
      </Button>
      <Button variant="ghost" disabled={props.busy} onClick={props.onBack}>
        Буцах
      </Button>
    </div>
  );
}
