import { describe, expect, it } from 'vitest';
import { DicomUnsupported, readDicom, toRgba } from './dicom';
import { fakeDicom } from './fakeDicom';

describe('DICOM уншигч', () => {
  it('шахалтгүй 16 битийн рентгенийг уншиж, цонхоор саарал болгоно', () => {
    const image = readDicom(fakeDicom({ rows: 2, cols: 2, pixels: [0, 1000, 2000, 4000] }));
    expect(image).toMatchObject({ width: 2, height: 2 });
    const rgba = toRgba(image, 2000, 4000);
    expect([rgba[0], rgba[4], rgba[12], rgba[3]]).toEqual([0, 64, 255, 255]);
  });

  it('MONOCHROME1 бол урвуулна', () => {
    const image = readDicom(fakeDicom({ rows: 1, cols: 2, pixels: [0, 4000], photometric: 'MONOCHROME1' }));
    const rgba = toRgba(image, 2000, 4000);
    expect([rgba[0], rgba[4]]).toEqual([255, 0]);
  });

  it('шахалттай (JPEG) DICOM, DICOM биш файлыг ойлгомжтой татгалзана', () => {
    expect(() => readDicom(fakeDicom({ rows: 1, cols: 1, pixels: [0], syntax: '1.2.840.10008.1.2.4.50' }))).toThrow(
      /шахалттай/,
    );
    expect(() => readDicom(new Uint8Array([1, 2, 3]))).toThrow(DicomUnsupported);
  });
});
