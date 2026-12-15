import { describe, expect, it } from 'vitest';
import { renderSms, smsSegments } from '../../../server/features/notify/sms-text';
import { segmentsOf, smsPreview } from './smsPreview';

describe('SMS-ийн урьдчилсан харагдац', () => {
  it('серверийн илгээх текст, хэсгийн тоотой таарна', () => {
    const template = 'Сайн байна уу, {нэр}. {огноо} {цаг} {эмнэлэг} {утас}';
    const preview = smsPreview(template, 'Туршилтын эмнэлэг', '77000001');
    const server = renderSms(template, {
      firstName: 'Болд',
      date: '2026.12.15',
      time: '10:00',
      clinic: 'Туршилтын эмнэлэг',
      phone: '77000001',
    });
    expect(preview.text).toBe(server);
    for (const text of ['', 'a'.repeat(161), 'а'.repeat(71), 'а'.repeat(135), preview.text]) {
      expect(segmentsOf(text)).toBe(smsSegments(text));
    }
  });
});
