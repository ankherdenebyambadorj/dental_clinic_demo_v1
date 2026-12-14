/** "Possible duplicate" check before a new patient is saved: same name, or a phone one slip away. */

export const normalizeName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('mn');

/** Same length, and either exactly one digit differs or two neighbouring digits are swapped. */
export function phonesSimilar(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  const diff = [...a].flatMap((ch, i) => (ch === b[i] ? [] : [i]));
  if (diff.length === 1) return true;
  return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
}

export interface PersonKey {
  fullName: string;
  phone: string;
}

export function isPossibleDuplicate(candidate: PersonKey, existing: PersonKey): boolean {
  return (
    normalizeName(candidate.fullName) === normalizeName(existing.fullName) ||
    phonesSimilar(candidate.phone, existing.phone)
  );
}

/** Shows only the first and last two digits, so a warning never reveals a whole phone number. */
export const maskPhone = (phone: string): string =>
  phone.length > 4 ? `${phone.slice(0, 2)}${'•'.repeat(phone.length - 4)}${phone.slice(-2)}` : phone;

/** Every phone one slip away from `phone`, for an indexed `phone in (...)` lookup. */
export function similarPhones(phone: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < phone.length; i++) {
    for (const d of '0123456789') if (d !== phone[i]) out.add(phone.slice(0, i) + d + phone.slice(i + 1));
    if (i + 1 < phone.length && phone[i] !== phone[i + 1]) {
      out.add(phone.slice(0, i) + phone[i + 1] + phone[i] + phone.slice(i + 2));
    }
  }
  return [...out];
}
