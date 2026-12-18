import type { AppointmentStatus, Role } from '../../lib/types';

export type ActionKind = 'confirm' | 'arrive' | 'seat' | 'finish' | 'bill' | 'rebook';

export interface MainAction {
  kind: ActionKind;
  label: string;
  /** Set when the role may not do it: the button is disabled and says why. */
  disabledReason?: string;
}

const LABELS: Record<ActionKind, string> = {
  confirm: 'Баталгаажуулах',
  arrive: 'Ирсэн',
  seat: 'Өрөөнд оруулах',
  finish: 'Дуусгах',
  bill: 'Тооцоо',
  rebook: 'Дахин захиалах',
};

const KIND_OF: Record<AppointmentStatus, ActionKind> = {
  requested: 'confirm',
  confirmed: 'arrive',
  arrived: 'seat',
  in_treatment: 'finish',
  done: 'bill',
  cancelled: 'rebook',
};

/** One main action per status. The server enforces the same permissions. */
export function mainAction(status: AppointmentStatus, role: Role): MainAction {
  const kind = KIND_OF[status];
  const action: MainAction = { kind, label: LABELS[kind] };
  if (role === 'doctor' && ['confirm', 'arrive', 'bill', 'rebook'].includes(kind)) {
    action.disabledReason = 'Ресепшн хийнэ';
  }
  // Round 2: the doctor starts the treatment; reception finishes it and takes the payment.
  if (role === 'doctor' && kind === 'finish') action.disabledReason = 'Ресепшн дуусгана';
  return action;
}

/** The admin watches the day (read only); reception and doctors run it. The server enforces the same. */
export const runsTheDay = (role: Role): boolean => role !== 'admin';
