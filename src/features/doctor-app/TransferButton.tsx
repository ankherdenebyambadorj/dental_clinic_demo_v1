import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { BookingOptions } from '../booking/flow';
import { Button, ErrorText, Sheet } from '../mobile/ui';
import { useDoctor } from './context';
import type { DoctorAppointment } from './types';

const field =
  'w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink outline-none focus:border-white';

/** "Өөр эмчид шилжүүлэх": asks reception or admin to move this appointment to another doctor. */
export function TransferButton({ appointment: a, compact }: { appointment: DoctorAppointment; compact?: boolean }) {
  const { canChange } = useDoctor();
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact ? (
        <button
          type="button"
          disabled={!canChange}
          onClick={() => setOpen(true)}
          className="rounded-full px-3 py-1 text-xs font-bold hover:bg-white/50 disabled:opacity-40"
        >
          Өөр эмчид шилжүүлэх
        </button>
      ) : (
        <Button variant="ghost" disabled={!canChange} onClick={() => setOpen(true)}>
          Өөр эмчид шилжүүлэх
        </Button>
      )}
      {open && <TransferSheet appointment={a} onClose={() => setOpen(false)} />}
    </>
  );
}

function TransferSheet({ appointment: a, onClose }: { appointment: DoctorAppointment; onClose: () => void }) {
  const { change, data } = useDoctor();
  const [doctors, setDoctors] = useState<{ id: string; fullName: string }[]>([]);
  const [toDoctorId, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    api<BookingOptions>('/public/booking-options')
      .then((o) => setDoctors(o.doctors.filter((d) => d.id !== data.profile.id)))
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [data.profile.id]);

  const send = async () => {
    setError(null);
    try {
      await change('/transfer-requests', { appointmentId: a.id, toDoctorId, reason: reason.trim() });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Sheet title="Өөр эмчид шилжүүлэх" onClose={onClose}>
      {sent ? (
        <div className="flex flex-col gap-3" role="status">
          <p>Хүсэлт ресепшнд очлоо. Зөвшөөрвөл цаг тэр эмч рүү шилжинэ.</p>
          <Button onClick={onClose}>Хаах</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-2">
            {a.patientName} · {a.serviceName}
          </p>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Эмч
            <select className={field} value={toDoctorId} onChange={(e) => setTo(e.target.value)} aria-label="Эмч">
              <option value="">Сонгоно уу</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Шалтгаан
            <textarea
              rows={2}
              className={field}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Жишээ нь: Мэс заслын эмч үзэх хэрэгтэй"
              aria-label="Шалтгаан"
            />
          </label>
          <ErrorText text={error} />
          <Button disabled={!toDoctorId || !reason.trim()} onClick={() => void send()}>
            Хүсэлт илгээх
          </Button>
        </div>
      )}
    </Sheet>
  );
}
