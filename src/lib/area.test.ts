import { describe, expect, it } from 'vitest';
import { areaOf } from './area';

describe('Хаягаар апп сонгох', () => {
  it('/doctor эмчийн апп, /app өвчтөний апп, /book захиалга', () => {
    expect(areaOf('/doctor')).toBe('doctor');
    expect(areaOf('/doctor/patients')).toBe('doctor');
    expect(areaOf('/app/treatment')).toBe('patient');
    expect(areaOf('/book')).toBe('booking');
  });

  it('бусад хаяг ажилтны веб, төстэй нэр эмчийн апп биш', () => {
    expect(areaOf('/')).toBe('staff');
    expect(areaOf('/doctors')).toBe('staff');
    expect(areaOf('/application')).toBe('staff');
  });
});
