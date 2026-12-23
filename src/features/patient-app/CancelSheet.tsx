import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { formatDateTime } from './format';
import { LATE_CANCEL_LABEL, type Appointment } from './types';
import { Button, ErrorText, Sheet } from './ui';

const REASONS = ['Завгүй болсон', 'Өвдөлт арилсан', 'Өөр цаг сонгоно'];
const OTHER = 'Бусад';

/** Design pages 14 and 43: "Цагаа цуцлах уу?" with reason chips; a late cancel needs a reason. */
export function CancelSheet({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { change, reload, canChange } = usePatient();
  const late = a.actions.cancel === 'with_reason';
  const [chip, setChip] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const reason = chip === OTHER ? text.trim() : (chip ?? '');

  const submit = async () => {
    setError(null);
    if (late && !reason) return setError('Цуцлах шалтгаанаа сонгох эсвэл бичнэ үү.');
    setBusy(true);
    try {
      await change(`/me/appointments/${a.id}/cancel`, reason ? { reason } : {});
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
    <Sheet title="Цагаа цуцлах уу?" onClose={onClose}>
      <div style={{ display: 'grid', gap: 14 }}>
        <p className="s-small s-mu">
          {a.serviceName} · {formatDateTime(a.startsAt)}
        </p>
        {late && <p className="s-alert">Цаг ойртсон тул энэ цуцлалт "{LATE_CANCEL_LABEL}" гэж тэмдэглэгдэнэ.</p>}
        <p className="s-b s-small">{late ? 'Шалтгаан' : 'Шалтгаан (заавал биш)'}</p>
        <div className="s-reasons" role="group" aria-label="Шалтгаан">
          {[...REASONS, OTHER].map((r) => (
            <button
              key={r}
              type="button"
              className="s-chip"
              aria-pressed={chip === r}
              onClick={() => setChip(chip === r ? null : r)}
            >
              {r}
            </button>
          ))}
        </div>
        {chip === OTHER && (
          <textarea
            className="s-field"
            aria-label="Шалтгаан"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder="Жишээ нь: ажил гарсан"
            style={{ minHeight: 90 }}
          />
        )}
        <ErrorText text={error} />
        <div className="s-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <Button variant="ghost" onClick={onClose}>
            Үгүй
          </Button>
          <button type="button" className="s-btn-bad" disabled={busy || !canChange} onClick={() => void submit()}>
            Тийм, цуцлах
          </button>
        </div>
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
      <div style={{ display: 'grid', gap: 14 }} data-testid="rebook">
        {booked ? (
          <p role="status">Шинэ цаг баталгаажлаа.</p>
        ) : slot === undefined ? (
          <p className="s-mu">Хамгийн ойрын сул цагийг хайж байна…</p>
        ) : slot ? (
          <>
            <p>Дахин цаг авах уу? {a.doctorName} эмчийн хамгийн ойрын сул цаг:</p>
            <p className="s-h3" data-testid="nearest-slot">
              {formatDateTime(slot.startsAt)}
            </p>
            <p className="s-small s-mu">{a.serviceName}</p>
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
