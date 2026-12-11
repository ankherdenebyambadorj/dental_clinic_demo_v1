import { useCallback, useMemo, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { formatDateTime, openDates } from './format';
import { DAYS_AHEAD, TimeChooser } from './TimeChooser';
import type { Appointment } from './types';
import { Button, ErrorText, Sheet } from '../mobile/ui';

const ALL_WEEKDAYS = { mon: 1, tue: 1, wed: 1, thu: 1, fri: 1, sat: 1 };

/** "Цаг солих": pick a new date and time; the moved appointment waits for reception again. */
export function MoveSheet({ appointment: a, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { clinic, change, reload, canChange } = usePatient();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hours = clinic.branches.find((b) => b.name === a.branchName)?.hours ?? ALL_WEEKDAYS;
  const dates = useMemo(() => openDates(new Date(), DAYS_AHEAD, hours), [hours]);
  const timesPath = useCallback((date: string) => `/me/available-times?date=${date}&appointmentId=${a.id}`, [a.id]);

  const submit = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      await change(`/me/appointments/${a.id}/move`, { startsAt: picked });
      await reload();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Цаг солих" onClose={onClose}>
      {picked ? (
        <div className="flex flex-col gap-4">
          <p>
            {formatDateTime(a.startsAt)} → <strong>{formatDateTime(picked)}</strong>
          </p>
          <p className="text-sm text-white/80">Шинэ цагийг ресепшн дахин баталгаажуулна.</p>
          <ErrorText text={error} />
          <Button disabled={busy || !canChange} onClick={submit}>
            Солихыг баталгаажуулах
          </Button>
          <Button variant="ghost" onClick={() => setPicked(null)}>
            Өөр цаг сонгох
          </Button>
        </div>
      ) : (
        <TimeChooser dates={dates} timesPath={timesPath} onPick={setPicked} />
      )}
    </Sheet>
  );
}
