export const REQUEST_KIND: Record<string, string> = { leave: 'Чөлөө', swap: 'Ээлж солих' };
export const REQUEST_STATUS: Record<string, string> = {
  pending: 'Хүлээгдэж буй',
  approved: 'Зөвшөөрсөн',
  rejected: 'Татгалзсан',
  cancelled: 'Цуцалсан',
};
export const statusPill = (s: string) =>
  s === 'approved' ? 'pill pill-ok' : s === 'rejected' ? 'pill pill-bad' : s === 'pending' ? 'pill pill-warn' : 'pill';
