import { describe, expect, it } from 'vitest';
import { auditLabel } from './labels';

describe('аудитын үйлдлийн нэр', () => {
  it('мэдэгдэх үйлдлийг монголоор харуулна', () => {
    expect(auditLabel('refund.create')).toBe('Буцаалт: нэмсэн');
    expect(auditLabel('staff.deactivate')).toBe('Ажилтан: ажлаас гарсан, эрх хаасан');
    expect(auditLabel('payment.void')).toBe('Төлбөр: хүчингүй болгосон');
  });

  it('үл мэдэгдэх кодыг өөрчлөхгүй', () => {
    expect(auditLabel('weird.thing')).toBe('weird.thing');
    expect(auditLabel('plain')).toBe('plain');
  });
});
