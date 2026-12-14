import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { formatDateTime } from './format';
import { LATE_CANCEL_LABEL, type Appointment } from './types';
import { Button, ErrorText, Sheet } from '../mobile/ui';

export function CancelSheet({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { change, reload, canChange } = usePatient();
  const late = a.actions.cancel === 'with_reason';
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const submit = async () => {
    setError(null);
    if (late && !reason.trim()) return setError('Цуцлах шалтгаанаа бичнэ үү.');
    setBusy(true);
    try {
      await change(`/me/appointments/${a.id}/cancel`, late ? { reason: reason.trim() } : {});
      // Reload only when the rebook sheet closes: the reload removes this card and the sheet with it.
      setCancelled(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };

  if (cancelled) return <RebookSheet appointment={a} onClose={() => void reload().then(onClose)} />;
  return (
    <Sheet title="Цаг цуцлах" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>
          {formatDateTime(a.startsAt)} · {a.serviceName}
        </p>
        {late && (
          <>
            <p className="note-warn text-sm">Цаг ойртсон тул энэ цуцлалт "{LATE_CANCEL_LABEL}" гэж тэмдэглэгдэнэ.</p>
            <label className="flex flex-col gap-2 text-sm">
              Шалтгаан
              <textarea
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-24 rounded-2xl border border-white/80 bg-white/50 p-3 text-ink placeholder-ink-3 outline-none focus:border-white"
                placeholder="Жишээ нь: ажил гарсан"
              />
            </label>
          </>
        )}
        <ErrorText text={error} />
        <Button variant="danger" disabled={busy || !canChange} onClick={submit}>
          Цуцлахыг баталгаажуулах
        </Button>
      </div>
    </Sheet>
  );
}

type Slot = { startsAt: string; branchId: string; serviceId: string; doctorId: string };

/** After a cancellation: the nearest free time with the same doctor and service, one tap to rebook. */
function RebookSheet({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { read, change, canChange } = usePatient();
  const [slot, setSlot] = useState<Slot | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    read<{ slot: Slot | null }>(`/me/nearest-time?appointmentId=${a.id}`)
      .then((r) => alive && setSlot(r.slot))
      .catch(() => alive && setSlot(null));
    return () => {
      alive = false;
    };
  }, [read, a.id]);

  const book = async (s: Slot) => {
    setError(null);
    setBusy(true);
    try {
      await change('/me/appointments', s);
      setBooked(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Цаг цуцлагдлаа" onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="rebook">
        {booked ? (
          <p role="status">Шинэ цагийн хүсэлт илгээгдлээ. Ресепшн баталгаажуулна.</p>
        ) : slot === undefined ? (
          <p className="text-ink-2">Хамгийн ойрын сул цагийг хайж байна…</p>
        ) : slot ? (
          <>
            <p>Дахин цаг авах уу? {a.doctorName} эмчийн хамгийн ойрын сул цаг:</p>
            <p className="text-2xl font-extrabold" data-testid="nearest-slot">
              {formatDateTime(slot.startsAt)}
            </p>
            <p className="text-sm text-ink-2">{a.serviceName}</p>
            <ErrorText text={error} />
            <Button disabled={busy || !canChange} onClick={() => void book(slot)}>
              Энэ цагийг авах
            </Button>
          </>
        ) : (
          <p>Ойрын 2 долоо хоногт {a.doctorName} эмчид сул цаг алга. "Шинэ цаг захиалах"-аас өөр өдөр сонгоно уу.</p>
        )}
        <Button variant="ghost" onClick={onClose}>
          Хаах
        </Button>
      </div>
    </Sheet>
  );
}
