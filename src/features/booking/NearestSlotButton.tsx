import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert } from './BookingUi';
import { ANY_DOCTOR, type Draft, type Slot } from './flow';

type Nearest = Slot & { date: string };

/** "Хамгийн ойрын сул цаг": skips picking a day and a time when any early time will do. */
export function NearestSlotButton({ draft, onFound }: { draft: Draft; onFound: (date: string, slot: Slot) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const find = async () => {
    setBusy(true);
    setNote(null);
    try {
      const params = new URLSearchParams({ branchId: draft.branchId ?? '', serviceId: draft.serviceId ?? '' });
      if (draft.doctorId && draft.doctorId !== ANY_DOCTOR) params.set('doctorId', draft.doctorId);
      const { slot } = await api<{ slot: Nearest | null }>(`/public/nearest-slot?${params}`);
      if (slot) onFound(slot.date, { startsAt: slot.startsAt, time: slot.time });
      else setNote('Ойрын 2 долоо хоногт сул цаг алга. Өдрөө сонгоно уу, эсвэл ресепшнд залгана уу.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="gi-ghost w-full" onClick={() => void find()} disabled={busy}>
        {busy ? 'Хайж байна…' : 'Хамгийн ойрын сул цаг'}
      </button>
      {note && <Alert>{note}</Alert>}
    </div>
  );
}
