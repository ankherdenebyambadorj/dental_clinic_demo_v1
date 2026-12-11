export type Area = 'booking' | 'patient' | 'doctor' | 'staff';

/** Which app a path opens: /book public booking, /app patient, /doctor doctor, everything else staff. */
export function areaOf(path: string): Area {
  const under = (base: string) => path === base || path.startsWith(`${base}/`);
  if (under('/book')) return 'booking';
  if (under('/app')) return 'patient';
  if (under('/doctor')) return 'doctor';
  return 'staff';
}
