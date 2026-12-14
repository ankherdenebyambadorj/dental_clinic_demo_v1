/** The doctor of the patient's latest visit that was not cancelled (by name, as the app gets it). */
export function previousDoctorName(appointments: { startsAt: string; status: string; doctorName: string }[]) {
  const seen = appointments
    .filter((a) => a.status !== 'cancelled' && a.status !== 'requested')
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return seen[0]?.doctorName ?? null;
}

/** Puts the previous doctor first; the others keep their order. */
export function previousFirst<T extends { fullName: string }>(doctors: T[], previous: string | null): T[] {
  if (!previous) return doctors;
  const own = doctors.filter((d) => d.fullName === previous);
  return [...own, ...doctors.filter((d) => d.fullName !== previous)];
}
