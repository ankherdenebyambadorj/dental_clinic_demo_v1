import { useState } from 'react';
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

  const submit = async () => {
    setError(null);
    if (late && !reason.trim()) return setError('Цуцлах шалтгаанаа бичнэ үү.');
    setBusy(true);
    try {
      await change(`/me/appointments/${a.id}/cancel`, late ? { reason: reason.trim() } : {});
      await reload();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Цаг цуцлах" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>
          {formatDateTime(a.startsAt)} · {a.serviceName}
        </p>
        {late && (
          <>
            <p className="rounded-2xl bg-amber-400/30 px-4 py-2 text-sm">
              Цаг ойртсон тул энэ цуцлалт "{LATE_CANCEL_LABEL}" гэж тэмдэглэгдэнэ.
            </p>
            <label className="flex flex-col gap-2 text-sm">
              Шалтгаан
              <textarea
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-24 rounded-2xl border border-white/40 bg-white/20 p-3 text-white placeholder-white/70 outline-none focus:border-white"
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
