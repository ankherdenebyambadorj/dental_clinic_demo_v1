import { describe, expect, it } from 'vitest';
import { DEFAULT_SMS_TEMPLATE, renderSms, smsSegments } from './sms-text';

describe('SMS текст', () => {
  it('загварын орлуулагчийг бөглөнө', () => {
    const text = renderSms(DEFAULT_SMS_TEMPLATE, {
      firstName: 'Бат',
      date: '2026.12.15',
      time: '10:00',
      clinic: 'Туршилтын эмнэлэг',
      phone: '77000001',
    });
    expect(text).toBe(
      'Сайн байна уу, Бат. Таныг 2026.12.15-ны 10:00-д Туршилтын эмнэлэг хүлээж байна. Өөрчлөх бол 77000001.',
    );
  });

  it('кирилл 70 тэмдэгт хүртэл 1 хэсэг, түүнээс урт бол 67-оор хуваана; латин 160', () => {
    expect(smsSegments('а'.repeat(70))).toBe(1);
    expect(smsSegments('а'.repeat(71))).toBe(2);
    expect(smsSegments('а'.repeat(134))).toBe(2);
    expect(smsSegments('а'.repeat(135))).toBe(3);
    expect(smsSegments('a'.repeat(160))).toBe(1);
    expect(smsSegments('a'.repeat(161))).toBe(2);
    expect(smsSegments('')).toBe(0);
  });
});
