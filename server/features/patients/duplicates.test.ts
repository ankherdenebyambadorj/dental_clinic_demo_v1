import { describe, expect, it } from 'vitest';
import { isPossibleDuplicate, normalizeName, phonesSimilar, similarPhones } from './duplicates';

describe('Давхардсан өвчтөн илрүүлэх', () => {
  it('нэрийг жижиг үсэг, илүү зайгүйгээр харьцуулна', () => {
    expect(normalizeName('  Туршилт   БАТ ')).toBe('туршилт бат');
  });

  it('нэг орон зөрүүтэй эсвэл хоёр орон солигдсон утсыг төстэй гэнэ', () => {
    expect(phonesSimilar('99110011', '99110012')).toBe(true);
    expect(phonesSimilar('99110011', '99110101')).toBe(true);
  });

  it('хоёр орон зөрүүтэй, ижил утсыг төстэй гэхгүй (ижил утсыг өөр дүрэм хориглоно)', () => {
    expect(phonesSimilar('99110011', '99110022')).toBe(false);
    expect(phonesSimilar('99110011', '99110011')).toBe(false);
  });

  it('ижил нэр эсвэл төстэй утас бол сэрэмжлүүлнэ, бусдад үгүй', () => {
    const existing = { fullName: 'Туршилт Бат', phone: '99110011' };
    expect(isPossibleDuplicate({ fullName: 'туршилт бат', phone: '88000000' }, existing)).toBe(true);
    expect(isPossibleDuplicate({ fullName: 'Өөр Хүн', phone: '99110012' }, existing)).toBe(true);
    expect(isPossibleDuplicate({ fullName: 'Өөр Хүн', phone: '88000000' }, existing)).toBe(false);
  });
});

describe('Төстэй утасны жагсаалт', () => {
  it('нэг орон солигдсон болон хөрш орон сэлгэсэн бүх дугаарыг гаргана, өөрийгөө оруулахгүй', () => {
    const list = similarPhones('99110011');
    expect(list).toContain('99110012');
    expect(list).toContain('99110101');
    expect(list).not.toContain('99110011');
    expect(list.every((p) => phonesSimilar('99110011', p))).toBe(true);
  });
});
