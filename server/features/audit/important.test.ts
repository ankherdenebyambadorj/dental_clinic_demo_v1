import { describe, expect, it } from 'vitest';
import { isImportant } from './important';

describe('Аудитын чухал үйлдэл', () => {
  it('буцаалт, хүчингүй болгох, файл татах, эрхийн өөрчлөлт чухал', () => {
    for (const a of [
      'refund.create',
      'payment.void',
      'invoice.void',
      'file.download',
      'staff.update',
      'staff.deactivate',
    ]) {
      expect(isImportant(a), a).toBe(true);
    }
  });

  it('өдөр тутмын үйлдэл чухал биш', () => {
    for (const a of ['appointment.create', 'payment.create', 'file.upload', 'service.update', 'room.ready']) {
      expect(isImportant(a), a).toBe(false);
    }
  });
});
