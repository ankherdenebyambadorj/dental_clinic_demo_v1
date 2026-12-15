/** Builds a tiny explicit-VR little-endian DICOM file for tests (fake data only). */
export function fakeDicom(opts: {
  rows: number;
  cols: number;
  pixels: number[];
  photometric?: string;
  syntax?: string;
}): Uint8Array {
  const parts: number[] = [];
  const u16 = (v: number) => parts.push(v & 0xff, (v >> 8) & 0xff);
  const u32 = (v: number) => (u16(v & 0xffff), u16((v >>> 16) & 0xffff));
  const tag = (g: number, e: number) => (u16(g), u16(e));
  // UIDs are padded with a null byte, text values with a space.
  const pad = (s: string, vr = 'UI') => (s.length % 2 ? `${s}${vr === 'UI' ? '\0' : ' '}` : s);
  const str = (g: number, e: number, vr: string, value: string) => {
    const v = pad(value, vr);
    tag(g, e);
    parts.push(vr.charCodeAt(0), vr.charCodeAt(1));
    u16(v.length);
    for (const c of v) parts.push(c.charCodeAt(0));
  };
  const us = (g: number, e: number, value: number) => {
    tag(g, e);
    parts.push(0x55, 0x53);
    u16(2);
    u16(value);
  };
  // File meta (group 2) is always explicit little endian; its group length comes first.
  const meta: number[] = [];
  const syntax = pad(opts.syntax ?? '1.2.840.10008.1.2.1');
  const metaBody = () => {
    const saved = parts.length;
    str(0x0002, 0x0010, 'UI', syntax);
    return parts.splice(saved);
  };
  const body = metaBody();
  tag(0x0002, 0x0000);
  parts.push(0x55, 0x4c);
  u16(4);
  u32(body.length);
  meta.push(...parts.splice(0), ...body);
  str(0x0028, 0x0004, 'CS', opts.photometric ?? 'MONOCHROME2');
  us(0x0028, 0x0002, 1);
  us(0x0028, 0x0010, opts.rows);
  us(0x0028, 0x0011, opts.cols);
  us(0x0028, 0x0100, 16);
  us(0x0028, 0x0103, 0);
  tag(0x7fe0, 0x0010);
  parts.push(0x4f, 0x57, 0, 0);
  u32(opts.pixels.length * 2);
  for (const p of opts.pixels) u16(p);
  return new Uint8Array([...new Array(128).fill(0), 0x44, 0x49, 0x43, 0x4d, ...meta, ...parts]);
}
