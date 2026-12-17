import { describe, expect, it } from 'vitest';
import { changeText, monthArrows, shiftMonthKey } from './change';

describe('өмнөх хугацаатай харьцуулах', () => {
  it('өсөлт, бууралтыг сумтай харуулна', () => {
    expect(changeText(12.4)).toBe('▲ 12%');
    expect(changeText(-5.6)).toBe('▼ 6%');
    expect(changeText(0.2)).toBe('0%');
  });

  it('өмнө нь өгөгдөлгүй бол юу ч харуулахгүй', () => {
    expect(changeText(null)).toBeNull();
  });

  it('сар солих нь оны заагаар зөв шилжинэ', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-06', 0)).toBe('2026-06');
  });
});

describe('Сарын товчны нэр', () => {
  it('өмнөх, дараах сарыг сарын дугаараар нь харуулна', () => {
    expect(monthArrows('2026-12')).toEqual({ prev: '< 11 сар', next: '1 сар >' });
    expect(monthArrows('2027-01')).toEqual({ prev: '< 12 сар', next: '2 сар >' });
  });
});
