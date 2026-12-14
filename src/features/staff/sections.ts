import type { Role } from '../../lib/types';
import type { SectionId } from './context';

export const SECTION_LABELS: Record<SectionId, string> = {
  home: 'Нүүр',
  booking: 'Захиалга',
  treatment: 'Эмчилгээ',
  patients: 'Өвчтөн',
  payments: 'Төлбөр',
  profile: 'Профайл',
};

/** The side rail by role. The server checks every request on its own as well. */
export function sectionsFor(role: Role): SectionId[] {
  if (role === 'doctor') return ['home', 'booking', 'treatment', 'patients', 'profile'];
  if (role === 'reception') return ['home', 'booking', 'patients', 'payments', 'profile'];
  return ['home', 'booking', 'treatment', 'patients', 'payments', 'profile'];
}

export type Tab = { id: string; label: string; count?: number };

/** Top tabs per section. Home room tabs come from the room list. */
export function tabsFor(section: SectionId, role: Role, roomTabs: Tab[]): Tab[] {
  switch (section) {
    case 'home':
      return role === 'admin'
        ? [
            { id: 'today', label: 'Өнөөдөр' },
            { id: 'week', label: '7 хоног' },
            { id: 'month', label: 'Сар' },
          ]
        : [...roomTabs, { id: 'waiting', label: 'Хүлээлгэ' }];
    case 'booking':
      // Doctors see their own day; confirming requests is reception's job.
      return role === 'doctor'
        ? [{ id: 'day', label: 'Өдрийн хуваарь' }]
        : [
            { id: 'day', label: 'Өдрийн хуваарь' },
            { id: 'requests', label: 'Хүсэлтүүд' },
          ];
    case 'treatment':
      return [
        { id: 'plans', label: 'Идэвхтэй төлөвлөгөө' },
        { id: 'visits', label: 'Дууссан үзлэг' },
        { id: 'services', label: 'Үйлчилгээ, үнэ' },
      ];
    case 'patients':
      return [
        { id: 'all', label: 'Бүгд' },
        { id: 'today', label: 'Өнөөдөр' },
        { id: 'balance', label: 'Үлдэгдэлтэй' },
      ];
    case 'payments':
      return [
        { id: 'unpaid', label: 'Төлөөгүй' },
        { id: 'paid', label: 'Төлсөн' },
        { id: 'all', label: 'Бүгд' },
        { id: 'closing', label: 'Өдрийн хаалт' },
        ...(role === 'admin' ? [{ id: 'refunds', label: 'Буцаалтын хүсэлт' }] : []),
      ];
    case 'profile':
      return [
        { id: 'me', label: 'Профайл' },
        { id: 'team', label: 'Эмч нар' },
        { id: 'settings', label: 'Тохиргоо' },
        { id: 'schedule', label: 'Хуваарь, чөлөө' },
        ...(role === 'doctor' ? [] : [{ id: 'tv', label: 'Хүлээлгийн ТВ' }]),
        ...(role === 'admin'
          ? [
              { id: 'requests', label: 'Хүсэлт, ирц' },
              { id: 'reports', label: 'Тайлан, цалин' },
              { id: 'clinic', label: 'Эмнэлэг' },
              { id: 'website', label: 'Вэбсайт' },
              { id: 'audit', label: 'Аудит' },
            ]
          : []),
      ];
  }
}
