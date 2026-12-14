import { describe, expect, it } from 'vitest';
import { addMonths, draftInstalments } from './instalments';

describe('Хуваан төлөх хуваарийн ноорог', () => {
  it('сар бүр, нийлбэр нь үлдэгдэлтэй тэнцүү', () => {
    const rows = draftInstalments(100_000, 3, '2026-12-14');
    expect(rows.map((r) => r.dueDate)).toEqual(['2027-01-14', '2027-02-14', '2027-03-14']);
    expect(rows.map((r) => Number(r.amount))).toEqual([33_333, 33_333, 33_334]);
  });
  it('сарын сүүлийн өдрийг хэтрүүлэхгүй', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  });
});
