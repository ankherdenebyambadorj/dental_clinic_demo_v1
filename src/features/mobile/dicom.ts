import { parseDicom, type DataSet } from 'dicom-parser';

/** Uncompressed transfer syntaxes the viewer can show (little endian, implicit or explicit VR). */
const SUPPORTED = new Set(['1.2.840.10008.1.2', '1.2.840.10008.1.2.1']);

/** Extra file-picker types when the clinic turned DICOM on (many systems save X-rays as .dcm). */
export const DICOM_ACCEPT = ',application/dicom,.dcm';

export class DicomUnsupported extends Error {}

export interface DicomImage {
  width: number;
  height: number;
  /** Window centre and width the image came with (or from its value range). */
  windowCenter: number;
  windowWidth: number;
  /** Modality values (after rescale), one per pixel. */
  values: Float32Array;
}

const first = (s: DataSet, tag: string): number | undefined => {
  const v = s.floatString(tag);
  return v === undefined || Number.isNaN(v) ? undefined : v;
};

/** Reads a single-frame grayscale DICOM (X-ray) into modality values. */
export function readDicom(bytes: Uint8Array): DicomImage {
  let s: DataSet;
  try {
    s = parseDicom(bytes);
  } catch {
    throw new DicomUnsupported('Файл DICOM биш эсвэл гэмтсэн байна.');
  }
  const syntax = (s.string('x00020010') ?? '').replace(/\0+$/, '').trim();
  if (!SUPPORTED.has(syntax))
    throw new DicomUnsupported('Энэ DICOM шахалттай тул харах боломжгүй. Татаж аваад тусгай программаар нээнэ үү.');
  if ((s.uint16('x00280002') ?? 1) !== 1)
    throw new DicomUnsupported('Өнгөт DICOM-ийг харах боломжгүй. Татаж аваад нээнэ үү.');
  const rows = s.uint16('x00280010') ?? 0;
  const cols = s.uint16('x00280011') ?? 0;
  const bits = s.uint16('x00280100') ?? 16;
  const signed = (s.uint16('x00280103') ?? 0) === 1;
  const pixels = s.elements.x7fe00010;
  if (!rows || !cols || !pixels || (bits !== 8 && bits !== 16)) {
    throw new DicomUnsupported('Зургийн өгөгдөл олдсонгүй.');
  }
  const count = rows * cols;
  if (pixels.length < count * (bits / 8)) throw new DicomUnsupported('Зургийн өгөгдөл дутуу байна.');
  const slope = first(s, 'x00281053') ?? 1;
  const intercept = first(s, 'x00281052') ?? 0;
  const view = new DataView(s.byteArray.buffer, s.byteArray.byteOffset + pixels.dataOffset, count * (bits / 8));
  const values = new Float32Array(count);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < count; i += 1) {
    const raw =
      bits === 8
        ? signed
          ? view.getInt8(i)
          : view.getUint8(i)
        : signed
          ? view.getInt16(i * 2, true)
          : view.getUint16(i * 2, true);
    const v = raw * slope + intercept;
    values[i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const center = first(s, 'x00281050') ?? (min + max) / 2;
  const windowWidth = first(s, 'x00281051') ?? Math.max(1, max - min);
  const invert = (s.string('x00280004') ?? '').trim() === 'MONOCHROME1';
  if (invert) for (let i = 0; i < count; i += 1) values[i] = max + min - values[i];
  return { width: cols, height: rows, windowCenter: invert ? max + min - center : center, windowWidth, values };
}

/** Grayscale RGBA for a canvas with the given window (brightness centre and contrast width). */
export function toRgba(image: DicomImage, center: number, width: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(image.values.length * 4));
  const low = center - width / 2;
  const scale = 255 / Math.max(1, width);
  for (let i = 0; i < image.values.length; i += 1) {
    const g = (image.values[i] - low) * scale;
    out[i * 4] = g;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = g;
    out[i * 4 + 3] = 255;
  }
  return out;
}
