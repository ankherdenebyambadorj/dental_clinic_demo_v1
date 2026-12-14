import { describe, expect, it } from 'vitest';
import { previousDoctorName, previousFirst } from './previousDoctor';

describe('Шинэ захиалгад өмнөх эмч эхэнд', () => {
  const appts = [
    { startsAt: '2026-10-01T01:00:00Z', status: 'done', doctorName: 'Эмч А' },
    { startsAt: '2026-11-01T01:00:00Z', status: 'done', doctorName: 'Эмч Б' },
    { startsAt: '2026-12-01T01:00:00Z', status: 'cancelled', doctorName: 'Эмч В' },
  ];

  it('цуцлаагүй хамгийн сүүлийн эмчийг эхэнд тавина', () => {
    const name = previousDoctorName(appts);
    expect(name).toBe('Эмч Б');
    const list = previousFirst([{ fullName: 'Эмч А' }, { fullName: 'Эмч Б' }, { fullName: 'Эмч В' }], name);
    expect(list.map((d) => d.fullName)).toEqual(['Эмч Б', 'Эмч А', 'Эмч В']);
  });

  it('өмнөх эмчгүй бол дарааллыг өөрчлөхгүй', () => {
    expect(previousDoctorName([])).toBeNull();
    expect(previousFirst([{ fullName: 'Эмч А' }], null)).toEqual([{ fullName: 'Эмч А' }]);
  });
});
