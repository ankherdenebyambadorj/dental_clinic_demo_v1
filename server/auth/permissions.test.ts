import { describe, expect, it } from 'vitest';
import { can, PERMISSIONS, type Permission } from './permissions';
import type { StaffRole } from '../db/schema';

const expected: Record<StaffRole, Permission[]> = {
  reception: [
    'appointments.view',
    'appointments.manage',
    'appointments.flow',
    'visits.seat',
    'visits.finish',
    'reminders.calls',
    'patients.view',
    'patients.manage',
    'patientLinks.review',
    'invoices.view',
    'payments.create',
    'files.upload',
    'files.view',
    'catalog.view',
    'plans.view',
    'transfers.decide',
    'tv.manage',
  ],
  doctor: [
    'appointments.view',
    'visits.seat',
    'visits.start',
    'patients.view',
    'files.upload',
    'files.view',
    'files.share',
    'visits.work',
    'teeth.write',
    'catalog.view',
    'plans.view',
    'plans.write',
    'doctorApp.use',
    'transfers.request',
  ],
  // The doctor app (/doctor) is for doctors only: it shows the signed-in doctor's own day.
  // Only the treating doctor asks for a transfer; the admin decides.
  // The admin watches the day but does not run it: no confirm, arrive, seat, start or finish.
  admin: (Object.keys(PERMISSIONS) as Permission[]).filter(
    (p) =>
      ![
        'reminders.calls',
        'doctorApp.use',
        'transfers.request',
        'appointments.flow',
        'visits.seat',
        'visits.start',
        'visits.finish',
      ].includes(p),
  ),
};

describe('Эрхийн хүснэгт', () => {
  for (const role of ['admin', 'reception', 'doctor'] as const) {
    for (const permission of Object.keys(PERMISSIONS) as Permission[]) {
      const allowed = expected[role].includes(permission);
      it(`${role} ${allowed ? 'зөвшөөрнө' : 'татгалзана'}: ${permission}`, () => {
        expect(can(role, permission)).toBe(allowed);
      });
    }
  }

  it('ресепшн буцаалт, үнэ өөрчлөх, файл хуваалцах эрхгүй', () => {
    expect(can('reception', 'refunds.create')).toBe(false);
    expect(can('reception', 'prices.manage')).toBe(false);
    expect(can('reception', 'files.share')).toBe(false);
  });

  it('админ өнөөдрийн урсгалыг зөвхөн харна', () => {
    expect(can('admin', 'appointments.view')).toBe(true);
    for (const p of ['appointments.flow', 'visits.seat', 'visits.start', 'visits.finish'] as const) {
      expect(can('admin', p)).toBe(false);
    }
  });

  it('эмчилгээг эмч эхлүүлж, ресепшн дуусгана', () => {
    expect(can('doctor', 'visits.start')).toBe(true);
    expect(can('doctor', 'visits.finish')).toBe(false);
    expect(can('reception', 'visits.finish')).toBe(true);
    expect(can('reception', 'visits.start')).toBe(false);
  });

  it('админ дуудлагын сануулга авахгүй', () => {
    expect(can('admin', 'reminders.calls')).toBe(false);
  });
});
