/**
 * Actions the admin should notice in the audit list: money going back or being voided,
 * file downloads and sharing, and changes to who may do what.
 */
const IMPORTANT_EXACT = new Set([
  'refund.create',
  'refund_request.create',
  'refund_request.approve',
  'refund_request.reject',
  'file.download',
  'file.share',
  'staff.update',
  'staff.deactivate',
  'staff.create_first_admin',
  'staff.create_from_invite',
  'invite.create',
  'invite.revoke',
  'settings.update',
  'booking_rules.schedule',
]);

export function isImportant(action: string): boolean {
  return IMPORTANT_EXACT.has(action) || action.endsWith('.void');
}
