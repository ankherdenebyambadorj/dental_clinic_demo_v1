import { describe, expect, it } from 'vitest';
import { checkInstalments, nextInstalment } from './instalment-rules';

const TODAY = '2026-12-14';

describe('Хуваан төлөх хуваарь', () => {
  it('үлдэгдэлтэй тэнцэх, өнөөдрөөс хойш өсөх огноотой хуваарийг зөвшөөрнө', () => {
    expect(
      checkInstalments(
        [
          { dueDate: '2026-12-14', amount: 50_000 },
          { dueDate: '2027-01-14', amount: 50_000 },
        ],
        100_000,
        TODAY,
      ),
    ).toBeNull();
  });

  it('нийлбэр үлдэгдэлтэй тэнцэхгүй бол татгалзана', () => {
    expect(checkInstalments([{ dueDate: '2027-01-14', amount: 90_000 }], 100_000, TODAY)).toMatch(/100,000₮/);
  });

  it('өнгөрсөн, давхардсан, буруу дараалсан огноог татгалзана', () => {
    expect(checkInstalments([{ dueDate: '2026-12-13', amount: 100_000 }], 100_000, TODAY)).toMatch(/өнөөдрөөс/);
    expect(
      checkInstalments(
        [
          { dueDate: '2027-01-14', amount: 50_000 },
          { dueDate: '2027-01-14', amount: 50_000 },
        ],
        100_000,
        TODAY,
      ),
    ).toMatch(/дараалан/);
  });

  it('бутархай, 0 дүн, 12-оос олон хуваалт, төлөгдсөн нэхэмжлэхийг татгалзана', () => {
    expect(checkInstalments([{ dueDate: '2027-01-14', amount: 0 }], 0, TODAY)).toMatch(/төлөгдсөн/);
    expect(
      checkInstalments(
        [
          { dueDate: '2027-01-14', amount: 50_000.5 },
          { dueDate: '2027-02-14', amount: 49_999.5 },
        ],
        100_000,
        TODAY,
      ),
    ).toMatch(/бүхэл/);
    const many = Array.from({ length: 13 }, (_, i) => ({
      dueDate: `2027-${String(i + 1).padStart(2, '0')}-01`,
      amount: 1,
    }));
    expect(checkInstalments(many.slice(0, 12).concat([{ dueDate: '2028-01-01', amount: 1 }]), 13, TODAY)).toMatch(/12/);
    expect(checkInstalments([], 100_000, TODAY)).toMatch(/12/);
  });
});

describe('Дараагийн төлөлт', () => {
  const plan = [
    { dueDate: '2026-12-20', amount: 40_000 },
    { dueDate: '2027-01-20', amount: 40_000 },
    { dueDate: '2027-02-20', amount: 20_000 },
  ];

  it('хуваарь гарснаас хойш төлсөн дүнгээр дараагийн огноо, үлдсэн дүнг олно', () => {
    expect(nextInstalment(plan, 0, TODAY)).toEqual({ dueDate: '2026-12-20', amount: 40_000, overdue: false });
    expect(nextInstalment(plan, 50_000, TODAY)).toEqual({ dueDate: '2027-01-20', amount: 30_000, overdue: false });
    expect(nextInstalment(plan, 10_000, '2026-12-21')).toEqual({
      dueDate: '2026-12-20',
      amount: 30_000,
      overdue: true,
    });
  });

  it('бүгдийг төлсөн эсвэл хуваарьгүй бол дараагийн төлөлтгүй', () => {
    expect(nextInstalment(plan, 100_000, TODAY)).toBeNull();
    expect(nextInstalment([], 0, TODAY)).toBeNull();
  });
});
