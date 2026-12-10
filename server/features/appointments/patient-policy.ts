import type { AppointmentStatus } from '../../db/schema';

/** Rule 4 numbers, stored in settings and changeable by an admin. */
export interface ChangeRules {
  freeHours: number;
  lockHours: number;
  maxMoves: number;
}

export type Refusal = { kind: 'refused'; code: string; message: string };
export type CancelDecision = { kind: 'free' } | { kind: 'with_reason' } | Refusal;
export type MoveDecision = { kind: 'allowed' } | Refusal;

interface Input {
  status: AppointmentStatus;
  startsAt: Date;
  now: Date;
  rules: ChangeRules;
}

type Window = 'free' | 'late' | 'locked';

function windowOf({ startsAt, now, rules }: Input): Window {
  const hoursLeft = (startsAt.getTime() - now.getTime()) / 3_600_000;
  if (hoursLeft >= rules.freeHours) return 'free';
  if (hoursLeft >= rules.lockHours) return 'late';
  return 'locked';
}

const notChangeable: Refusal = {
  kind: 'refused',
  code: 'not_changeable',
  message: 'Энэ цагийг аппаас өөрчлөх боломжгүй. Ресепшн рүү залгана уу.',
};

const callReception = (rules: ChangeRules): Refusal => ({
  kind: 'refused',
  code: 'call_reception',
  message: `Цаг эхлэхэд ${rules.lockHours} цаг хүрэхгүй үлдсэн тул аппаас өөрчлөх боломжгүй. Ресепшн рүү залгана уу.`,
});

export function decidePatientCancel(input: Input): CancelDecision {
  if (input.status === 'requested') return { kind: 'free' };
  if (input.status !== 'confirmed') return notChangeable;
  const w = windowOf(input);
  if (w === 'free') return { kind: 'free' };
  if (w === 'late') return { kind: 'with_reason' };
  return callReception(input.rules);
}

export function decidePatientMove(input: Input & { moveCount: number }): MoveDecision {
  const { rules } = input;
  const maxMoves: Refusal = {
    kind: 'refused',
    code: 'max_moves',
    message: `Цагаа дээд тал нь ${rules.maxMoves} удаа шилжүүлэх боломжтой. Ресепшн рүү залгана уу.`,
  };
  if (input.status === 'requested') return input.moveCount < rules.maxMoves ? { kind: 'allowed' } : maxMoves;
  if (input.status !== 'confirmed') return notChangeable;
  const w = windowOf(input);
  if (w === 'locked') return callReception(rules);
  if (w === 'late') {
    return {
      kind: 'refused',
      code: 'reception_only',
      message: `Цаг эхлэхэд ${rules.freeHours} цаг хүрэхгүй үлдсэн тул зөвхөн ресепшнээр шилжүүлнэ. Ресепшн рүү залгана уу.`,
    };
  }
  return input.moveCount < rules.maxMoves ? { kind: 'allowed' } : maxMoves;
}

export const LATE_CANCEL_REASON_REQUIRED = 'Цаг эхлэхэд ойрхон байгаа тул цуцлах шалтгаанаа бичнэ үү.';
