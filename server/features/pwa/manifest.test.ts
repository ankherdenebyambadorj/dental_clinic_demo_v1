import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { iconVersion, renderDefaultIcon, renderLogoIcon } from './icons';
import { buildManifest, shortName } from './manifest';
import { DOCTOR_AREA, PATIENT_AREA } from './pwa-areas';

describe('PWA manifest', () => {
  it('нэр нь эмнэлгийн нэр, богино нэр эхний 12 тэмдэгт, эхлэх хаяг /app', () => {
    const m = buildManifest('Инээмсэглэл Шүдний Эмнэлэг', PATIENT_AREA, 'v1');
    expect(m).toMatchObject({
      name: 'Инээмсэглэл Шүдний Эмнэлэг',
      short_name: 'Инээмсэглэл',
      start_url: '/app',
      scope: '/app',
      id: '/app',
      display: 'standalone',
    });
    expect(m.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
    expect(m.icons[0].src).toBe('/app/icons/192.png?v=v1');
  });

  it('эмчийн апп: нэр нь эмнэлгийн нэр + " Эмч", богино нэр "Эмч", эхлэх хаяг /doctor', () => {
    const m = buildManifest('Инээмсэглэл Шүдний Эмнэлэг', DOCTOR_AREA, 'v1');
    expect(m).toMatchObject({
      name: 'Инээмсэглэл Шүдний Эмнэлэг Эмч',
      short_name: 'Эмч',
      start_url: '/doctor',
      scope: '/doctor',
      id: '/doctor',
    });
    expect(m.icons[1].src).toBe('/doctor/icons/512.png?v=v1');
  });

  it('кирилл үсгийг байтаар биш тэмдэгтээр тоолно', () => {
    expect(shortName('Өнөр Үүр Шүдний Төв')).toBe('Өнөр Үүр Шүд');
    expect(Array.from(shortName('Өнөр Үүр Шүдний Төв'))).toHaveLength(12);
    expect(shortName('Богино')).toBe('Богино');
  });

  it('лого солигдвол дүрсний хувилбар өөрчлөгдөнө', () => {
    expect(iconVersion('logo.png')).not.toBe(iconVersion('logo2.png'));
    expect(iconVersion('')).toBe(iconVersion(''));
  });
});

describe('PWA дүрс', () => {
  it('лого байхгүй бол шүдний дүрсийг 192 ба 512 пикселээр гаргана', async () => {
    for (const size of [192, 512] as const) {
      const meta = await sharp(await renderDefaultIcon(size)).metadata();
      expect(meta).toMatchObject({ format: 'png', width: size, height: size });
    }
  });

  it('оруулсан логог дөрвөлжин PNG болгож хэмжээг нь өөрчилнө', async () => {
    const wideLogo = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#ff0000' } })
      .jpeg()
      .toBuffer();
    const meta = await sharp(await renderLogoIcon(wideLogo, 512)).metadata();
    expect(meta).toMatchObject({ format: 'png', width: 512, height: 512 });
  });
});
