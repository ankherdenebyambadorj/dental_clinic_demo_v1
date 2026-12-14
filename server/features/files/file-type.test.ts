import { describe, expect, it } from 'vitest';
import { detectFileType, MAX_FILE_BYTES } from './file-type';

const bytes = (...values: number[]) => Uint8Array.from(values);

describe('Файлын төрөл (6)', () => {
  it('JPG, PNG, PDF-ийг жинхэнэ агуулгаар нь танина', () => {
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe('image/jpeg');
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(detectFileType(new TextEncoder().encode('%PDF-1.7\n'))).toBe('application/pdf');
  });

  it('нэрээ .jpg болгосон өөр файлыг татгалзана', () => {
    expect(detectFileType(new TextEncoder().encode('<html>hi</html>'))).toBeNull();
    expect(detectFileType(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).toBeNull(); // GIF
    expect(detectFileType(bytes())).toBeNull();
  });

  it('DICOM-ийг зөвхөн асаалттай үед танина', () => {
    const dicom = new Uint8Array(140);
    dicom.set([0x44, 0x49, 0x43, 0x4d], 128);
    expect(detectFileType(dicom)).toBeNull();
    expect(detectFileType(dicom, { dicom: true })).toBe('application/dicom');
    expect(detectFileType(new Uint8Array(140), { dicom: true })).toBeNull();
  });

  it('дээд хэмжээ 20MB', () => {
    expect(MAX_FILE_BYTES).toBe(20 * 1024 * 1024);
  });
});
