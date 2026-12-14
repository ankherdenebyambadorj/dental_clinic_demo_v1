import type { AppointmentStatus } from '../../db/schema';
import { formatClinicDateTime } from '../../lib/time';
import { decidePatientCancel, decidePatientMove, type ChangeRules, type Refusal } from '../appointments/patient-policy';
import { PAYMENT_METHOD_LABELS } from '../payments/money-rules';

/** What the patient app may offer. The server still decides on every request. */
export type CancelAction = 'free' | 'with_reason' | 'call_reception' | 'none';
export type MoveAction = 'allowed' | 'call_reception' | 'none';

export interface AppointmentActions {
  cancel: CancelAction;
  move: MoveAction;
  /** Until when cancel and move are free (confirmed appointments only). */
  freeUntil: Date | null;
  /** One Mongolian line for the appointment card. */
  note: string | null;
}

export interface PatientRules extends ChangeRules {
  noShowLimit: number;
  noShowWindowDays: number;
}

const OPEN: AppointmentStatus[] = ['requested', 'confirmed'];
const refusalAction = (r: Refusal) => (r.code === 'not_changeable' ? 'none' : 'call_reception');

export function appointmentActions(input: {
  status: AppointmentStatus;
  startsAt: Date;
  now: Date;
  moveCount: number;
  rules: ChangeRules;
}): AppointmentActions {
  const { status, startsAt, now, rules } = input;
  if (!OPEN.includes(status) || startsAt <= now) return { cancel: 'none', move: 'none', freeUntil: null, note: null };

  const c = decidePatientCancel(input);
  const m = decidePatientMove(input);
  const cancel: CancelAction = c.kind === 'refused' ? refusalAction(c) : c.kind;
  const move: MoveAction = m.kind === 'refused' ? refusalAction(m) : 'allowed';
  const freeUntil =
    status === 'confirmed' && c.kind === 'free' ? new Date(startsAt.getTime() - rules.freeHours * 3_600_000) : null;
  return { cancel, move, freeUntil, note: noteFor(status, cancel, move, freeUntil, rules) };
}

function noteFor(
  status: AppointmentStatus,
  cancel: CancelAction,
  move: MoveAction,
  freeUntil: Date | null,
  rules: ChangeRules,
): string {
  const maxMoves = `Цагаа дээд тал нь ${rules.maxMoves} удаа солих боломжтой тул солих бол ресепшн рүү залгана уу.`;
  if (status === 'requested') {
    const base = 'Хүсэлт баталгаажаагүй байна. Хүссэн үедээ цуцалж болно.';
    return move === 'allowed' ? base : `${base} ${maxMoves}`;
  }
  if (cancel === 'free' && freeUntil) {
    const base = `${formatClinicDateTime(freeUntil)} хүртэл чөлөөтэй цуцалж, сольж болно.`;
    return move === 'allowed' ? base : `${formatClinicDateTime(freeUntil)} хүртэл чөлөөтэй цуцалж болно. ${maxMoves}`;
  }
  if (cancel === 'with_reason') {
    return 'Чөлөөтэй өөрчлөх хугацаа дууссан. Цуцлах бол шалтгаанаа бичнэ, "Оройтсон цуцлалт" гэж тэмдэглэгдэнэ. Солих бол ресепшн рүү залгана уу.';
  }
  return `Цаг эхлэхэд ${rules.lockHours} цаг хүрэхгүй үлдсэн тул өөрчлөх бол ресепшн рүү залгана уу.`;
}

/** The "Дүрэм" sheet. Every number comes from the settings row. */
export function ruleTexts(r: PatientRules): string[] {
  const texts = [
    `Цаг эхлэхээс ${r.freeHours} ба түүнээс дээш цагийн өмнө чөлөөтэй цуцалж, сольж болно.`,
    r.lockHours > 0
      ? `Цаг эхлэхээс ${r.lockHours}–${r.freeHours} цагийн өмнө цуцлах бол шалтгаанаа бичнэ. Энэ нь "Оройтсон цуцлалт" гэж тэмдэглэгдэнэ. Энэ хугацаанд цагаа зөвхөн ресепшнээр солино.`
      : `Цаг эхлэхээс ${r.freeHours} цагаас бага хугацааны өмнө цуцлах бол шалтгаанаа бичнэ. Энэ нь "Оройтсон цуцлалт" гэж тэмдэглэгдэнэ. Энэ хугацаанд цагаа зөвхөн ресепшнээр солино.`,
  ];
  if (r.lockHours > 0) {
    texts.push(`Цаг эхлэхэд ${r.lockHours} цаг хүрэхгүй үлдсэн бол аппаас өөрчлөхгүй, ресепшн рүү залгана уу.`);
  }
  texts.push(
    `Нэг цагийг дээд тал нь ${r.maxMoves} удаа сольж болно.`,
    'Баталгаажаагүй хүсэлтийг хүссэн үедээ цуцалж болно.',
    `${r.noShowWindowDays} хоногт ${r.noShowLimit} удаа ирээгүй эсвэл оройтож цуцалбал дараагийн хүсэлтийг ресепшн шалгана.`,
  );
  return texts;
}

/** "Хэрхэн төлөх вэ?" No online payment in version 1. */
export function howToPayTexts(qpayEnabled = false): string[] {
  const atDesk = [PAYMENT_METHOD_LABELS.cash, PAYMENT_METHOD_LABELS.card, PAYMENT_METHOD_LABELS.transfer];
  return [
    `Төлбөрөө эмнэлгийн ресепшнд төлнө: ${atDesk.join(', ')}.`,
    qpayEnabled
      ? 'Аппаас нэхэмжлэх дээрх "QPay-ээр төлөх" товчоор банкны аппаараа QR уншуулж төлж болно.'
      : 'Аппаар онлайн төлбөр хийх боломжгүй.',
    'Төлсний дараа ресепшн бүртгэж, үлдэгдэл энд шинэчлэгдэнэ.',
    'Асуух зүйл байвал ресепшн рүү залгана уу.',
  ];
}
