import { describe, expect, it } from 'vitest';
import { isInFrame, redirectUrl } from './frame';

describe('Нэвтрэх: frame ба буцах хаяг', () => {
  it('frame дотор байгааг танина', () => {
    const top = {};
    expect(isInFrame({ self: {}, top })).toBe(true);
    expect(isInFrame({ self: top, top })).toBe(false);
  });

  it('буцах хаяг нь одоогийн origin ба тухайн хэсгийн эхлэл', () => {
    const at = (pathname: string) => redirectUrl({ origin: 'https://app.clinic.mn', pathname });
    expect(at('/doctor')).toBe('https://app.clinic.mn/doctor');
    expect(at('/doctor/patients')).toBe('https://app.clinic.mn/doctor');
    expect(at('/app/treatment')).toBe('https://app.clinic.mn/app');
    expect(at('/staff')).toBe('https://app.clinic.mn/staff');
  });

  it('вэбсайт эсвэл /book-оос нэвтэрвэл ажилтны хэсэг рүү буцна', () => {
    expect(redirectUrl({ origin: 'https://x.mn', pathname: '/' })).toBe('https://x.mn/staff');
    expect(redirectUrl({ origin: 'https://x.mn', pathname: '/book' })).toBe('https://x.mn/staff');
  });
});
