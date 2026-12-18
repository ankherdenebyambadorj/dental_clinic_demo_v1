import { REVIEW_HINT } from './ReviewMark';
import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { addDays, date, dayLabel, isoDay, money, time } from '../../lib/format';
import { STATUS_LABELS, type DayAppointment } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { TimePicker, type Slot } from './TimePicker';

type Mode = 'view' | 'move' | 'cancel';

/** Details of one appointment with confirm, move (new time + reason) and cancel (reason). */
export function AppointmentDialog({
  appt,
  onClose,
  onChanged,
}: {
  appt: DayAppointment;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { token, me, go, refreshBadges } = useStaff();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('view');
  const [reason, setReason] = useState('');
  const [day, setDay] = useState(isoDay(appt.startsAt));
  const [slot, setSlot] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canManage = me.role !== 'doctor';
  const open = ['requested', 'confirmed'].includes(appt.status);

  const send = async (path: string, body: object, done: string) => {
    setError(null);
    try {
      await api(`/appointments/${appt.id}/${path}`, { token, body });
      toast(done);
      refreshBadges();
      onChanged();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog title={`${time(appt.startsAt)} · ${appt.patientName}`} onClose={onClose} wide={mode === 'move'}>
      {mode === 'view' && (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            {date(appt.startsAt)} {time(appt.startsAt)}–{time(appt.endsAt)} · {STATUS_LABELS[appt.status]}
          </p>
          <p>
            {appt.serviceName} · {money(appt.price)}
          </p>
          <p>
            {appt.doctorName} · {appt.roomName} өрөө
          </p>
          {appt.allergy && <p className="note-bad">Харшил: {appt.allergy}</p>}
          {appt.needsReview && <p className="note-bad">⚠️ {REVIEW_HINT}</p>}
          {appt.cancelReason && <p>Цуцалсан шалтгаан: {appt.cancelReason}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {canManage && appt.status === 'requested' && (
              <Button onClick={() => void send('confirm', {}, 'Баталгаажлаа')}>Баталгаажуулах</Button>
            )}
            {canManage && open && (
              <Button variant="ghost" onClick={() => setMode('move')}>
                Шилжүүлэх
              </Button>
            )}
            {canManage && ['requested', 'confirmed', 'arrived'].includes(appt.status) && (
              <Button variant="danger" onClick={() => setMode('cancel')}>
                Цуцлах
              </Button>
            )}
            <Button variant="ghost" onClick={() => go('patients', 'all', appt.patientId)}>
              Өвчтөний карт
            </Button>
          </div>
        </div>
      )}
      {mode === 'cancel' && (
        <div className="flex flex-col gap-3">
          <Field label="Цуцлах шалтгаан">
            <TextInput
              value={reason}
              onChange={setReason}
              placeholder="Жишээ: Эмч өвчтэй"
              ariaLabel="Цуцлах шалтгаан"
            />
          </Field>
          <ErrorText>{error}</ErrorText>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={() => void send('cancel', { reason }, 'Цуцаллаа')}
            >
              Цуцлахыг батлах
            </Button>
            <Button variant="ghost" onClick={() => setMode('view')}>
              Буцах
            </Button>
          </div>
        </div>
      )}
      {mode === 'move' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setDay(addDays(day, -1))}>
              ‹
            </Button>
            <span className="font-bold">{dayLabel(day)}</span>
            <Button size="sm" variant="ghost" onClick={() => setDay(addDays(day, 1))}>
              ›
            </Button>
          </div>
          <TimePicker
            date={day}
            doctorId={appt.doctorId}
            serviceId={appt.serviceId}
            patientId={appt.patientId}
            exceptAppointmentId={appt.id}
            value={slot?.startsAt ?? null}
            onPick={setSlot}
          />
          <Field label="Шилжүүлэх шалтгаан">
            <TextInput
              value={reason}
              onChange={setReason}
              placeholder="Жишээ: Үйлчлүүлэгчийн хүсэлтээр"
              ariaLabel="Шилжүүлэх шалтгаан"
            />
          </Field>
          <ErrorText>{error}</ErrorText>
          <div className="flex gap-2">
            <Button
              disabled={!slot || !reason.trim()}
              onClick={() =>
                slot && void send('move', { startsAt: slot.startsAt, reason }, `${slot.time} руу шилжүүллээ`)
              }
            >
              Шилжүүлэх
            </Button>
            <Button variant="ghost" onClick={() => setMode('view')}>
              Буцах
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
