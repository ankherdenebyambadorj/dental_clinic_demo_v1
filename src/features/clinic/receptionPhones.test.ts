import { describe, expect, it } from 'vitest';
import { receptionPhones } from './receptionPhones';

const branch = (name: string, phone: string | null) => ({ name, phone, address: '', hours: {} });

describe('Ресепшн рүү залгах утас', () => {
  it('салбар бүрийг өөрийн утсаар, утасгүй салбарыг эмнэлгийн утсаар', () => {
    const clinic = { name: 'Эмнэлэг', phone: '77001122', branches: [branch('Төв', '77001133'), branch('Зүүн', null)] };
    expect(receptionPhones(clinic)).toEqual([
      { label: 'Төв', phone: '77001133' },
      { label: 'Зүүн', phone: '77001122' },
    ]);
  });

  it('эмнэлгийн утасгүй бол утасгүй салбарыг алгасна', () => {
    const clinic = { name: 'Эмнэлэг', phone: null, branches: [branch('Төв', '77001133'), branch('Зүүн', null)] };
    expect(receptionPhones(clinic)).toEqual([{ label: 'Төв', phone: '77001133' }]);
  });

  it('салбаргүй бол эмнэлгийн утас', () => {
    expect(receptionPhones({ name: 'Эмнэлэг', phone: '77001122', branches: [] })).toEqual([
      { label: 'Эмнэлэг', phone: '77001122' },
    ]);
  });

  it('утас огт байхгүй бол хоосон (товч нуугдана)', () => {
    expect(receptionPhones({ name: 'Эмнэлэг', phone: null, branches: [branch('Төв', null)] })).toEqual([]);
  });
});
