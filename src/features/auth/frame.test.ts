import { describe, expect, it } from 'vitest';
import { isInFrame, redirectUrl } from './frame';

describe('Нэвтрэх: frame ба буцах хаяг', () => {
  it('frame дотор байгааг танина', () => {
    const top = {};
    expect(isInFrame({ self: {}, top })).toBe(true);
    expect(isInFrame({ self: top, top })).toBe(false);
  });

  it('буцах хаяг нь одоогийн origin', () => {
    expect(redirectUrl({ origin: 'https://app.clinic.mn', pathname: '/doctor' })).toBe('https://app.clinic.mn/doctor');
  });
});
