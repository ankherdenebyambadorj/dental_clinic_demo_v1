import { useState } from 'react';
import { usePatient } from './context';
import { formatTime, localDate, weekdayLabel } from './format';
import { CallReceptionButton } from './CallReception';
import { CancelSheet } from './CancelSheet';
import { MoveSheet } from './MoveSheet';
import { LATE_CANCEL_LABEL, STATUS_LABELS, type Appointment } from './types';
import { Button, Card } from './ui';

const TAG: Record<Appointment['status'], string> = {
  requested: 's-tag s-tag-warn',
  confirmed: 's-tag s-tag-ok',
  arrived: 's-tag',
  in_treatment: 's-tag',
  done: 's-tag',
  cancelled: 's-tag s-tag-bad',
};

const minutes = (a: Appointment) => Math.round((new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 60000);

/** Design page 14: date tile, service, time · length · doctor, status, Шилжүүлэх and Цуцлах. */
export function AppointmentCard(props: { appointment: Appointment; showActions: boolean; first?: boolean }) {
  const { appointment: a, showActions } = props;
  const { clinic, canChange } = usePatient();
  const [sheet, setSheet] = useState<'cancel' | 'move' | null>(null);
  const canCancel = a.actions.cancel === 'free' || a.actions.cancel === 'with_reason';
  const canMove = a.actions.move === 'allowed';
  const needsCall = !canCancel && !canMove && a.actions.cancel === 'call_reception';
  const day = localDate(a.startsAt);

  return (
    <Card testId="appointment-card">
      <div className="s-appt">
        <span className={props.first ? 's-date-tile s-now' : 's-date-tile'}>
          <span className="s-tiny">{Number(day.slice(5, 7))} сар</span>
          <b>{Number(day.slice(8))}</b>
          <span className="s-tiny">{weekdayLabel(day)}</span>
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 className="s-h3">{a.serviceName}</h3>
          <p className="s-small s-mu">
            {formatTime(a.startsAt)} · {minutes(a)} мин · {a.doctorName}
            {a.branchName ? ` · ${a.branchName}` : ''}
          </p>
          <div className="s-row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <span className={TAG[a.status]}>{STATUS_LABELS[a.status]}</span>
            {a.lateCancel && <span className="s-tag s-tag-warn">{LATE_CANCEL_LABEL}</span>}
          </div>
        </div>
        {showActions && (canCancel || canMove) && (
          <div className="s-appt-actions">
            {canMove && (
              <Button variant="ghost" disabled={!canChange} onClick={() => setSheet('move')}>
                Шилжүүлэх
              </Button>
            )}
            {canCancel && (
              <Button variant="danger" disabled={!canChange} onClick={() => setSheet('cancel')}>
                Цуцлах
              </Button>
            )}
          </div>
        )}
      </div>
      {a.changedByClinic && (
        <p className="s-alert" style={{ marginTop: 12 }}>
          Эмнэлэг өөрчилсөн{a.cancelReason ? `: ${a.cancelReason}` : ''}
        </p>
      )}
      {showActions && a.actions.note && (
        <p className="s-tiny s-mu" style={{ marginTop: 10 }}>
          {a.actions.note}
        </p>
      )}
      {showActions && (needsCall || a.actions.move === 'call_reception') && (
        <div style={{ marginTop: 12 }}>
          <CallReceptionButton clinic={clinic} />
        </div>
      )}
      {sheet === 'cancel' && <CancelSheet appointment={a} onClose={() => setSheet(null)} />}
      {sheet === 'move' && <MoveSheet appointment={a} onClose={() => setSheet(null)} />}
    </Card>
  );
}
