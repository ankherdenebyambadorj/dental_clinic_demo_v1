import type { StaffRole } from '../db/schema';

/**
 * Who may do what. Doctors are further limited to their own appointments and
 * patients inside the services. Admin never gets call reminders.
 */
export const PERMISSIONS = {
  'appointments.view': ['admin', 'reception', 'doctor'],
  'appointments.manage': ['admin', 'reception'],
  // Running the day (confirm, arrive, seat, finish, room ready): the admin only watches it.
  'appointments.flow': ['reception'],
  'visits.seat': ['reception', 'doctor'],
  // Starting and finishing a visit: the treating doctor.
  'visits.run': ['doctor'],
  'reminders.calls': ['reception'],
  'patients.view': ['admin', 'reception', 'doctor'],
  'patients.manage': ['admin', 'reception'],
  'patientLinks.review': ['admin', 'reception'],
  'invoices.view': ['admin', 'reception'],
  'payments.create': ['admin', 'reception'],
  'refunds.create': ['admin'],
  'files.upload': ['admin', 'reception', 'doctor'],
  'files.view': ['admin', 'reception', 'doctor'],
  'files.share': ['admin', 'doctor'],
  'visits.work': ['admin', 'doctor'],
  'teeth.write': ['admin', 'doctor'],
  'rooms.ready': ['reception'],
  'catalog.view': ['admin', 'reception', 'doctor'],
  'prices.manage': ['admin'],
  'team.manage': ['admin'],
  'settings.manage': ['admin'],
  'site.manage': ['admin'],
  'reports.view': ['admin'],
  'pay.manage': ['admin'],
  'audit.view': ['admin'],
  'plans.view': ['admin', 'reception', 'doctor'],
  'plans.write': ['admin', 'doctor'],
  'doctorApp.use': ['doctor'],
  'transfers.request': ['doctor'],
  'transfers.decide': ['admin', 'reception'],
  'announcements.manage': ['admin'],
  'staffRequests.decide': ['admin'],
  'timesheets.view': ['admin'],
  'tv.manage': ['admin', 'reception'],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: StaffRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
}
