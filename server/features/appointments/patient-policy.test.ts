import { describe, expect, it } from 'vitest';
import { decidePatientCancel, decidePatientMove } from './patient-policy';

const rules = { freeHours: 24, lockHours: 2, maxMoves: 2 };
const now = new Date('2026-12-10T04:00:00Z');
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe('Өвчтөн цуцлах (4)', () => {
  it('баталгаажаагүй хүсэлтийг хэзээ ч чөлөөтэй цуцална', () => {
    expect(decidePatientCancel({ status: 'requested', startsAt: inHours(1), now, rules }).kind).toBe('free');
  });

  it('24-өөс дээш цагийн өмнө чөлөөтэй цуцална', () => {
    expect(decidePatientCancel({ status: 'confirmed', startsAt: inHours(24), now, rules }).kind).toBe('free');
  });

  it('2-24 цагийн хооронд шалтгаантай цуцлана (late_cancel)', () => {
    expect(decidePatientCancel({ status: 'confirmed', startsAt: inHours(23.9), now, rules }).kind).toBe('with_reason');
    expect(decidePatientCancel({ status: 'confirmed', startsAt: inHours(2), now, rules }).kind).toBe('with_reason');
  });

  it('2 цагаас бага үлдсэн бол аппаас цуцлахгүй, ресепшн рүү залгана', () => {
    const d = decidePatientCancel({ status: 'confirmed', startsAt: inHours(1.9), now, rules });
    expect(d).toMatchObject({ kind: 'refused', code: 'call_reception' });
  });

  it('ирсэн, эмчилгээнд орсон, дууссан, цуцлагдсан цагийг өөрчлөхгүй', () => {
    for (const status of ['arrived', 'in_treatment', 'done', 'cancelled'] as const) {
      expect(decidePatientCancel({ status, startsAt: inHours(48), now, rules }).kind).toBe('refused');
    }
  });

  it('админы өөрчилсөн тоог дагана', () => {
    const custom = { freeHours: 48, lockHours: 6, maxMoves: 1 };
    expect(decidePatientCancel({ status: 'confirmed', startsAt: inHours(30), now, rules: custom }).kind).toBe(
      'with_reason',
    );
    expect(decidePatientCancel({ status: 'confirmed', startsAt: inHours(5), now, rules: custom }).kind).toBe('refused');
  });
});

describe('Өвчтөн шилжүүлэх (4)', () => {
  it('баталгаажаагүй хүсэлтийг 2 хүртэл удаа шилжүүлнэ', () => {
    expect(decidePatientMove({ status: 'requested', startsAt: inHours(1), now, moveCount: 1, rules }).kind).toBe(
      'allowed',
    );
    expect(decidePatientMove({ status: 'requested', startsAt: inHours(1), now, moveCount: 2, rules })).toMatchObject({
      kind: 'refused',
      code: 'max_moves',
    });
  });

  it('24-өөс дээш цагийн өмнө 2 хүртэл удаа шилжүүлнэ', () => {
    expect(decidePatientMove({ status: 'confirmed', startsAt: inHours(30), now, moveCount: 0, rules }).kind).toBe(
      'allowed',
    );
    expect(decidePatientMove({ status: 'confirmed', startsAt: inHours(30), now, moveCount: 2, rules })).toMatchObject({
      kind: 'refused',
      code: 'max_moves',
    });
  });

  it('2-24 цагийн хооронд зөвхөн ресепшнээр шилжүүлнэ', () => {
    expect(decidePatientMove({ status: 'confirmed', startsAt: inHours(10), now, moveCount: 0, rules })).toMatchObject({
      kind: 'refused',
      code: 'reception_only',
    });
  });

  it('2 цагаас бага үлдсэн бол ресепшн рүү залгана', () => {
    expect(decidePatientMove({ status: 'confirmed', startsAt: inHours(1), now, moveCount: 0, rules })).toMatchObject({
      kind: 'refused',
      code: 'call_reception',
    });
  });
});
