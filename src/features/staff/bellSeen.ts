/** Bell items this person has already seen, kept on this device (no server column needed). */
const LIMIT = 300;
const keyOf = (staffId: string) => `bell-seen:${staffId}`;

export function readSeen(staffId: string): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(keyOf(staffId)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveSeen(staffId: string, seen: Set<string>): void {
  try {
    localStorage.setItem(keyOf(staffId), JSON.stringify([...seen].slice(-LIMIT)));
  } catch {
    // Private mode or a full disk: the dot simply comes back next time.
  }
}
