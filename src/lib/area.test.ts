import { describe, expect, it } from 'vitest';
import { areaOf, legacyStaffUrl, tvToken } from './area';

describe('Хаягаар апп сонгох', () => {
  it('/doctor эмчийн апп, /app өвчтөний апп, /book захиалга, /staff ажилтны веб', () => {
    expect(areaOf('/doctor')).toBe('doctor');
    expect(areaOf('/doctor/patients')).toBe('doctor');
    expect(areaOf('/app/treatment')).toBe('patient');
    expect(areaOf('/book')).toBe('booking');
    expect(areaOf('/staff')).toBe('staff');
    expect(areaOf('/staff/')).toBe('staff');
  });

  it('бусад хаяг үйлчлүүлэгчийн вэбсайт, төстэй нэр апп биш', () => {
    expect(areaOf('/')).toBe('site');
    expect(areaOf('/doctors')).toBe('site');
    expect(areaOf('/application')).toBe('site');
    expect(areaOf('/staffing')).toBe('site');
  });
});

describe('Хуучин ажилтны холбоос', () => {
  it('нүүр хуудсанд #хэсэг байвал /staff руу шилжүүлнэ', () => {
    expect(legacyStaffUrl('/', '#patients/all')).toBe('/staff#patients/all');
    expect(legacyStaffUrl('/', '#/home')).toBe('/staff#/home');
  });

  it('#-гүй эсвэл өөр хуудас бол шилжүүлэхгүй', () => {
    expect(legacyStaffUrl('/', '')).toBeNull();
    expect(legacyStaffUrl('/', '#')).toBeNull();
    expect(legacyStaffUrl('/services', '#patients')).toBeNull();
  });
});

describe('Хүлээлгийн ТВ', () => {
  it('/tv/<түлхүүр> ТВ дэлгэц нээнэ, түлхүүрийг уншина', () => {
    expect(areaOf('/tv/abc_123')).toBe('tv');
    expect(tvToken('/tv/abc_123')).toBe('abc_123');
  });

  it('түлхүүргүй /tv эсвэл төстэй нэр вэбсайт хэвээр', () => {
    expect(areaOf('/tv')).toBe('site');
    expect(areaOf('/tv/')).toBe('site');
    expect(areaOf('/tvshow')).toBe('site');
  });
});
