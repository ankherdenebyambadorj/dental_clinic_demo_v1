import { useState } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import type { DayAppointment, Room } from '../../lib/types';
import { Button, Dialog, Empty, ErrorText } from '../shell/ui';
import { useToast } from '../shell/toast';
import { useStaff } from '../staff/context';
import { mainAction, type ActionKind } from './actions';
import { FinishDialog } from './FinishDialog';

/** Runs the main action of an appointment; a busy room opens a free-room choice, finishing opens the payment dialog. */
export function useAppointmentActions(onDone: () => void) {
  const { token, me, go, refreshBadges, reloadLists } = useStaff();
  const toast = useToast();
  const [seating, setSeating] = useState<{ appt: DayAppointment; reason: string; rooms: Room[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState<DayAppointment | null>(null);

  const after = (text: string) => {
    toast(text);
    onDone();
    refreshBadges();
    reloadLists();
  };

  async function seat(appt: DayAppointment, roomId?: string) {
    try {
      await api(`/appointments/${appt.id}/seat`, { token, body: roomId ? { roomId } : {} });
      setSeating(null);
      after(`${appt.patientName} өрөөнд орлоо`);
    } catch (err) {
      if (err instanceof ApiError && ['room_cleaning', 'room_busy_now', 'invalid_room'].includes(err.code)) {
        const free = await api<{ rooms: Room[] }>(`/appointments/${appt.id}/free-rooms`, { token });
        setSeating({ appt, reason: err.message, rooms: free.rooms });
      } else toast(errorMessage(err), 'error');
    }
  }

  async function run(appt: DayAppointment, kind: ActionKind = mainAction(appt.status, me.role).kind) {
    setBusy(true);
    try {
      if (kind === 'confirm') {
        await api(`/appointments/${appt.id}/confirm`, { token, body: {} });
        after('Баталгаажлаа');
      } else if (kind === 'arrive') {
        await api(`/appointments/${appt.id}/arrive`, { token, body: {} });
        after(`${appt.patientName} ирлээ`);
      } else if (kind === 'seat') {
        await seat(appt);
      } else if (kind === 'finish') {
        if (!appt.visitId) throw new ApiError(409, 'no_visit', 'Үзлэг эхлээгүй байна.');
        setFinishing(appt);
      } else if (kind === 'bill') {
        go('payments', 'unpaid', appt.invoiceId ?? `patient:${appt.patientId}`);
      } else {
        go('booking', 'day', `rebook:${appt.patientId}:${appt.serviceId}:${appt.doctorId}`);
      }
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const finishDialog = finishing && (
    <FinishDialog
      appt={finishing}
      onClose={() => setFinishing(null)}
      onDone={(text) => {
        setFinishing(null);
        after(text);
      }}
    />
  );

  const seatDialog = seating && (
    <Dialog title="Сул өрөө сонгох" onClose={() => setSeating(null)}>
      <ErrorText>{seating.reason}</ErrorText>
      <div className="mt-4 flex flex-col gap-2">
        {seating.rooms.length === 0 && <Empty>Одоогоор сул, бэлэн өрөө алга. Өрөө чөлөөлөгдөхийг хүлээнэ үү.</Empty>}
        {seating.rooms.map((r) => (
          <Button key={r.id} onClick={() => void seat(seating.appt, r.id)}>
            {r.name} өрөөнд оруулах
          </Button>
        ))}
      </div>
    </Dialog>
  );

  const dialog = (
    <>
      {seatDialog}
      {finishDialog}
    </>
  );
  return { run, busy, dialog };
}
