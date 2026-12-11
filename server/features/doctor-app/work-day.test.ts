import { describe, expect, it } from 'vitest';
import { freeGaps, workingHours } from './work-day';

const BRANCH = { mon: ['09:00', '18:00'], sat: ['10:00', '15:00'] } as Record<string, [string, string]>;

describe('Эмчийн ажлын цаг', () => {
  it('эмчийн цаг тохируулаагүй бол салбарын цаг', () => {
    expect(workingHours(BRANCH, null, 'mon')).toEqual(['09:00', '18:00']);
  });

  it('эмчийн цаг салбарын цагийн дотор хумигдана', () => {
    expect(workingHours(BRANCH, { isDayOff: false, startTime: '08:00', endTime: '13:00' }, 'mon')).toEqual([
      '09:00',
      '13:00',
    ]);
  });

  it('амралтын өдөр, ням гараг, салбар хаалттай өдөр ажлын цаггүй', () => {
    expect(workingHours(BRANCH, { isDayOff: true, startTime: null, endTime: null }, 'mon')).toBeNull();
    expect(workingHours({ ...BRANCH, sun: ['09:00', '12:00'] }, null, 'sun')).toBeNull();
    expect(workingHours(BRANCH, null, 'tue')).toBeNull();
  });
});

describe('Сул завсар', () => {
  it('цагуудын хоорондох 15 минутаас урт сул завсрыг олно', () => {
    const gaps = freeGaps(
      ['09:00', '12:00'],
      [
        [600, 630], // 10:00-10:30
        [640, 660], // 10:40-11:00: the 10 minutes before it are too short
      ],
    );
    expect(gaps).toEqual([
      { start: '09:00', end: '10:00', minutes: 60 },
      { start: '11:00', end: '12:00', minutes: 60 },
    ]);
  });

  it('давхардсан, ажлын цагаас гадуурх цагийг зөв тооцно', () => {
    expect(
      freeGaps(
        ['09:00', '10:00'],
        [
          [500, 560],
          [550, 580],
        ],
      ),
    ).toEqual([{ start: '09:40', end: '10:00', minutes: 20 }]);
  });

  it('өнгөрсөн хэсгийг тооцохгүй', () => {
    expect(freeGaps(['09:00', '12:00'], [], 11 * 60 + 30)).toEqual([{ start: '11:30', end: '12:00', minutes: 30 }]);
    expect(freeGaps(['09:00', '12:00'], [], 12 * 60)).toEqual([]);
  });

  it('ажлын цаггүй өдөр сул завсаргүй', () => {
    expect(freeGaps(null, [])).toEqual([]);
  });
});
