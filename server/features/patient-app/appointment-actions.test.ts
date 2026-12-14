import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '../../lib/time';
import { appointmentActions, howToPayTexts, ruleTexts } from './appointment-actions';

const rules = { freeHours: 24, lockHours: 2, maxMoves: 2, noShowLimit: 3, noShowWindowDays: 90 };
const now = zonedToUtc('2026-12-14', 8 * 60);
const hoursLater = (h: number) => new Date(now.getTime() + h * 3_600_000);
const actions = (over: Partial<Parameters<typeof appointmentActions>[0]>) =>
  appointmentActions({ status: 'confirmed', startsAt: hoursLater(48), now, moveCount: 0, rules, ...over });

describe('Үйлчлүүлэгчийн аппын товчнууд (дүрэм 4-ийг дагана)', () => {
  it(`${rules.freeHours}+ цагийн өмнө: цуцлах, солих чөлөөтэй, хэдэн цаг хүртэл гэдгийг хэлнэ`, () => {
    const a = actions({ startsAt: hoursLater(30) });
    expect(a).toMatchObject({ cancel: 'free', move: 'allowed' });
    expect(a.freeUntil?.toISOString()).toBe(hoursLater(6).toISOString());
    expect(a.note).toBe('2026.12.14 14:00 хүртэл чөлөөтэй цуцалж, сольж болно.');
  });

  it('2-24 цагийн хооронд: цуцлахад шалтгаан, солих бол ресепшн', () => {
    const a = actions({ startsAt: hoursLater(5) });
    expect(a).toMatchObject({ cancel: 'with_reason', move: 'call_reception', freeUntil: null });
    expect(a.note).toContain('Оройтсон цуцлалт');
  });

  it('2 цагаас бага үлдсэн: зөвхөн ресепшн рүү залгана', () => {
    const a = actions({ startsAt: hoursLater(1) });
    expect(a).toMatchObject({ cancel: 'call_reception', move: 'call_reception' });
    expect(a.note).toContain('ресепшн рүү залгана уу');
  });

  it('баталгаажаагүй хүсэлтийг хэзээ ч цуцална, солих тоо дуусвал ресепшн', () => {
    expect(actions({ status: 'requested', startsAt: hoursLater(1) })).toMatchObject({
      cancel: 'free',
      move: 'allowed',
    });
    expect(actions({ status: 'requested', moveCount: 2 })).toMatchObject({ cancel: 'free', move: 'call_reception' });
  });

  it('солих дээд тоо хүрсэн бол чөлөөт хугацаанд ч солихгүй', () => {
    const a = actions({ moveCount: 2 });
    expect(a).toMatchObject({ cancel: 'free', move: 'call_reception' });
    expect(a.note).toContain('2 удаа');
  });

  it('өнгөрсөн, цуцлагдсан, дууссан цагт товч байхгүй', () => {
    expect(actions({ startsAt: hoursLater(-1) })).toMatchObject({ cancel: 'none', move: 'none', note: null });
    expect(actions({ status: 'cancelled' })).toMatchObject({ cancel: 'none', move: 'none' });
    expect(actions({ status: 'done' })).toMatchObject({ cancel: 'none', move: 'none' });
  });

  it('админ тоог өөрчилбөл (48/3) товчнууд шинэ тоог дагана', () => {
    const custom = { ...rules, freeHours: 48, lockHours: 3 };
    expect(actions({ startsAt: hoursLater(30), rules: custom }).cancel).toBe('with_reason');
    expect(actions({ startsAt: hoursLater(2.5), rules: custom }).cancel).toBe('call_reception');
  });
});

describe('Дүрмийн текст тохиргооноос', () => {
  it('тоонууд тохиргооноос орно', () => {
    const texts = ruleTexts({ ...rules, freeHours: 48, maxMoves: 1 }).join('\n');
    expect(texts).toContain('48');
    expect(texts).toContain('дээд тал нь 1 удаа');
    expect(texts).toContain('90 хоногт 3 удаа');
  });

  it('түгжих цаг 0 бол "залгана" мөр гарахгүй', () => {
    expect(ruleTexts({ ...rules, lockHours: 0 }).join('\n')).not.toContain('хүрэхгүй үлдсэн');
  });

  it('төлөх заавар онлайн төлбөргүй гэж хэлнэ', () => {
    const texts = howToPayTexts().join('\n');
    expect(texts).toContain('Бэлэн, Карт, Данс');
    expect(texts).toContain('онлайн төлбөр');
    expect(texts).not.toContain('QPay');
  });

  it('QPay асаалттай бол аппаас QPay-ээр төлөхийг хэлнэ, ресепшний аргад QPay нэмэгдэхгүй', () => {
    const texts = howToPayTexts(true).join('\n');
    expect(texts).toContain('QPay-ээр төлөх');
    expect(texts).toContain('ресепшнд төлнө: Бэлэн, Карт, Данс.');
    expect(texts).not.toContain('онлайн төлбөр хийх боломжгүй');
  });
});
