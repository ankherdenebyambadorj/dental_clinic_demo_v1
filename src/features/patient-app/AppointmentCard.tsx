import { useState } from 'react';
import { usePatient } from './context';
import { formatDate, formatTime, localDate, weekdayLabel } from './format';
import { CallReceptionButton } from './CallReception';
import { CancelSheet } from './CancelSheet';
import { MoveSheet } from './MoveSheet';
import { LATE_CANCEL_LABEL, STATUS_LABELS, type Appointment } from './types';
import { Button, Card } from '../mobile/ui';
import { StatusPill } from '../shell/StatusPill';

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
        <div className="flex flex-col">
          {showActions && <span className="text-[15px] leading-5 font-extrabold">Дараагийн цаг</span>}
          <span className={showActions ? 'muted text-[15px] leading-5' : 'text-[15px] font-extrabold'}>
            {weekdayLabel(localDate(a.startsAt))} {formatDate(a.startsAt)}
          </span>
        </div>
        <span className="text-[34px] leading-[38px] font-extrabold tracking-tight">{formatTime(a.startsAt)}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-3">
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent font-extrabold text-white"
        >
          {Array.from(a.doctorName.trim())[0] ?? '•'}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-extrabold">{a.doctorName}</span>
          <span className="muted truncate text-[13px]">
            {a.serviceName}, {a.branchName}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <StatusPill status={a.status} labels={STATUS_LABELS} />
          {a.lateCancel && <span className="pill pill-warn">{LATE_CANCEL_LABEL}</span>}
        </span>
      </div>
      {a.changedByClinic && (
        <p className="note-warn mt-2 text-sm">Эмнэлэг өөрчилсөн{a.cancelReason ? `: ${a.cancelReason}` : ''}</p>
      )}
      {showActions && a.actions.note && <p className="muted mt-3 text-[12.5px] leading-[18px]">{a.actions.note}</p>}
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
                <Button variant="danger" disabled={!canChange} onClick={() => setSheet('cancel')}>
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
