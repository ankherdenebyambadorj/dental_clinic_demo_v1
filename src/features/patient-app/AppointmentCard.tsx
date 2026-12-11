import { useState } from 'react';
import { usePatient } from './context';
import { formatDateTime } from './format';
import { CallReceptionButton } from './CallReception';
import { CancelSheet } from './CancelSheet';
import { MoveSheet } from './MoveSheet';
import { LATE_CANCEL_LABEL, STATUS_LABELS, type Appointment } from './types';
import { Button, Card } from '../mobile/ui';

/** One appointment. Buttons follow `actions` from the server; the server checks again on save. */
export function AppointmentCard({ appointment: a, showActions }: { appointment: Appointment; showActions: boolean }) {
  const { clinic, canChange } = usePatient();
  const [sheet, setSheet] = useState<'cancel' | 'move' | null>(null);
  const canCancel = a.actions.cancel === 'free' || a.actions.cancel === 'with_reason';
  const canMove = a.actions.move === 'allowed';
  const needsCall = !canCancel && !canMove && a.actions.cancel === 'call_reception';

  return (
    <Card testId="appointment-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold">{formatDateTime(a.startsAt)}</p>
          <p className="text-white/90">{a.serviceName}</p>
          <p className="text-sm text-white/80">
            {a.doctorName} · {a.branchName}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-medium">{STATUS_LABELS[a.status]}</span>
          {a.lateCancel && (
            <span className="rounded-full bg-amber-400/80 px-3 py-1 text-xs font-semibold text-slate-900">
              {LATE_CANCEL_LABEL}
            </span>
          )}
        </div>
      </div>
      {a.changedByClinic && (
        <p className="mt-2 text-sm text-amber-100">Эмнэлэг өөрчилсөн{a.cancelReason ? `: ${a.cancelReason}` : ''}</p>
      )}
      {showActions && a.actions.note && <p className="mt-3 text-sm text-white/90">{a.actions.note}</p>}
      {showActions && (canCancel || canMove || needsCall) && (
        <div className="mt-4 flex flex-col gap-2">
          {(canCancel || canMove) && (
            <div className="grid grid-cols-2 gap-2">
              {canMove ? (
                <Button disabled={!canChange} onClick={() => setSheet('move')}>
                  Цаг солих
                </Button>
              ) : (
                <span />
              )}
              {canCancel && (
                <Button variant="ghost" disabled={!canChange} onClick={() => setSheet('cancel')}>
                  Цуцлах
                </Button>
              )}
            </div>
          )}
          {(needsCall || a.actions.move === 'call_reception') && <CallReceptionButton clinic={clinic} />}
        </div>
      )}
      {sheet === 'cancel' && <CancelSheet appointment={a} onClose={() => setSheet(null)} />}
      {sheet === 'move' && <MoveSheet appointment={a} onClose={() => setSheet(null)} />}
    </Card>
  );
}
