/** The header search hands its text to the patient list, which may already be open. */
const EVENT = 'staff-patient-search';
let pending = '';

export function askPatientSearch(q: string): void {
  pending = q;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: q }));
}

/** The text asked for before the list opened; read once. */
export function takePatientSearch(): string {
  const q = pending;
  pending = '';
  return q;
}

export function onPatientSearch(fn: (q: string) => void): () => void {
  const handler = (e: Event) => {
    pending = '';
    fn((e as CustomEvent<string>).detail);
  };
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
