import { useState, type ReactNode } from 'react';
import type { Badges } from '../../lib/types';
import { ROLE_LABELS } from '../../lib/types';
import { usePrefs } from '../shell/prefs';
import { Avatar, CountBadge, Tabs } from '../shell/ui';
import { useStaff, type SectionId } from './context';
import { SECTION_ICONS, SECTION_LABELS, sectionsFor, type Tab } from './sections';

const BADGE_OF: Partial<Record<SectionId, keyof Badges>> = {
  home: 'home',
  booking: 'bookings',
  patients: 'patients',
  payments: 'payments',
};

/** Frame: clinic chip, section tabs, user chip, and the side rail (bottom bar on phones). */
export function StaffShell(props: {
  section: SectionId;
  tabs: Tab[];
  tab: string;
  onTab: (id: string) => void;
  badges: Badges | null;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const { me, clinic, go, staff } = useStaff();
  const { prefs } = usePrefs();
  const [menu, setMenu] = useState(false);
  const photo = staff.find((s) => s.id === me.id)?.photoUrl ?? null;
  const name = me.fullName || me.email;

  return (
    <div
      className={`relative min-h-dvh overflow-x-hidden bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400 text-white ${prefs.motion3d ? 'motion-3d' : ''}`}
    >
      <div aria-hidden className={`pointer-events-none fixed inset-0 ${prefs.movingBackground ? 'moving-bg' : ''}`}>
        <div className="blob absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/25 blur-3xl" />
        <div className="blob blob-2 absolute -right-16 -bottom-24 h-[28rem] w-[28rem] rounded-full bg-indigo-400/30 blur-3xl" />
      </div>

      <nav
        aria-label="Үндсэн цэс"
        className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-white/30 bg-cyan-700/70 p-1 backdrop-blur-xl md:inset-y-0 md:right-auto md:w-56 md:flex-col md:justify-start md:gap-1 md:border-t-0 md:border-r md:bg-white/10 md:p-4"
      >
        <div className="mb-6 hidden items-center gap-3 md:flex" data-testid="clinic-chip">
          {clinic.logoUrl ? (
            <img src={clinic.logoUrl} alt="" className="h-10 w-10 rounded-full bg-white/80 object-contain p-0.5" />
          ) : (
            <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-xl">
              🦷
            </span>
          )}
          <span className="text-sm leading-tight font-semibold" data-testid="clinic-name">
            {clinic.name}
          </span>
        </div>
        {sectionsFor(me.role).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            aria-current={props.section === id ? 'page' : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-xs transition md:flex-none md:flex-row md:gap-3 md:px-3 md:py-2 md:text-sm ${
              props.section === id ? 'bg-white text-slate-800 shadow' : 'hover:bg-white/15'
            }`}
          >
            <span aria-hidden>{SECTION_ICONS[id]}</span>
            <span>{SECTION_LABELS[id]}</span>
            {BADGE_OF[id] && props.badges && <CountBadge n={props.badges[BADGE_OF[id]]} />}
          </button>
        ))}
      </nav>

      <div className="relative pb-24 md:pb-8 md:pl-56">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-white/20 bg-white/10 px-4 py-3 backdrop-blur-xl">
          <span className="flex items-center gap-2 md:hidden" data-testid="clinic-chip-mobile">
            {clinic.logoUrl ? (
              <img src={clinic.logoUrl} alt="" className="h-8 w-8 rounded-full bg-white/80 object-contain" />
            ) : (
              <span aria-hidden>🦷</span>
            )}
            <span className="text-sm font-semibold">{clinic.name}</span>
          </span>
          <h1 className="text-xl font-semibold">{SECTION_LABELS[props.section]}</h1>
          <div className="order-last w-full overflow-x-auto md:order-none md:w-auto md:flex-1">
            <Tabs
              label={`${SECTION_LABELS[props.section]} хэсгүүд`}
              tabs={props.tabs}
              value={props.tab}
              onChange={props.onTab}
            />
          </div>
          <div className="relative ml-auto">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-2 rounded-full bg-white/15 py-1 pr-3 pl-1 hover:bg-white/25"
              data-testid="user-chip"
            >
              <Avatar url={photo} name={name} size={32} />
              <span className="text-left text-sm leading-tight">
                <span className="block font-medium">{name}</span>
                <span className="block text-xs text-white/80">{ROLE_LABELS[me.role]}</span>
              </span>
            </button>
            {menu && (
              <div
                role="menu"
                className="absolute right-0 z-50 mt-2 w-44 rounded-2xl bg-white p-1 text-slate-800 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded-xl px-3 py-2 text-left hover:bg-slate-100"
                  onClick={() => {
                    setMenu(false);
                    go('profile', 'me');
                  }}
                >
                  Профайл
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded-xl px-3 py-2 text-left hover:bg-slate-100"
                  onClick={props.onSignOut}
                >
                  Гарах
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto flex max-w-7xl flex-col gap-4 p-4">{props.children}</main>
      </div>
    </div>
  );
}
