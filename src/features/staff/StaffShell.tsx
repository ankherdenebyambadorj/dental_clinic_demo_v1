import { useState, type ReactNode } from 'react';
import type { Badges } from '../../lib/types';
import { ROLE_LABELS } from '../../lib/types';
import { CalendarDays, ChevronDown, CircleUserRound, House, Users, Wallet } from 'lucide-react';
import { ClinicLogo, ToothMark } from '../shell/Glass';
import { usePrefs } from '../shell/prefs';
import { Avatar, CountBadge, Tabs } from '../shell/ui';
import { useStaff, type SectionId } from './context';
import { SECTION_LABELS, sectionsFor, type Tab } from './sections';

const BADGE_OF: Partial<Record<SectionId, keyof Badges>> = {
  home: 'home',
  booking: 'flaggedBookings',
  patients: 'patients',
  payments: 'payments',
};

/** Frame after design/glass/GlassReception.dc.html: clinic chip, tab bar, user chip, side rail (bottom bar on phones), glass pane. */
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
    <div className={`relative min-h-dvh overflow-x-hidden text-ink ${prefs.motion3d ? 'motion-3d' : ''}`}>
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-3 pt-4 pb-28 md:gap-6 md:px-[clamp(16px,7vw,102px)] md:pt-[30px] md:pb-10">
        <header className="flex flex-wrap items-center gap-3 md:flex-nowrap md:gap-5">
          <div
            className="glass flex h-14 min-w-0 flex-1 items-center gap-2.5 rounded-[28px] py-1.5 pr-[18px] pl-1.5 md:max-w-[360px] md:flex-none"
            data-testid="clinic-chip"
          >
            <ClinicLogo clinic={clinic} size={44} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-extrabold" data-testid="clinic-name">
                {clinic.name}
              </span>
              <span className="muted truncate text-[11.5px] leading-[15px]">{SECTION_LABELS[props.section]}</span>
            </span>
          </div>
          <h1 className="sr-only">{SECTION_LABELS[props.section]}</h1>
          <div className="order-last flex w-full justify-center md:order-none md:w-auto md:min-w-0 md:flex-1">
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
              className="glass flex h-14 items-center gap-2.5 rounded-[28px] py-1.5 pr-4 pl-1.5 text-left"
              data-testid="user-chip"
            >
              <Avatar url={photo} name={name} size={44} />
              <span className="hidden min-w-0 flex-col sm:flex">
                <span className="max-w-44 truncate text-[13.5px] font-extrabold">{name}</span>
                <span className="muted text-[11.5px] leading-[15px]">{ROLE_LABELS[me.role]}</span>
              </span>
              <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2.2} />
            </button>
            {menu && (
              <div
                role="menu"
                className="glass rise absolute right-0 z-50 mt-2 flex w-[280px] flex-col gap-1.5 rounded-[26px] bg-paper/95 p-2"
              >
                <span className="px-3.5 pt-1.5 sm:hidden">
                  <span className="block text-sm font-extrabold">{name}</span>
                  <span className="muted block text-xs">{ROLE_LABELS[me.role]}</span>
                </span>
                <button
                  type="button"
                  role="menuitem"
                  className="glass-item min-h-12 w-full px-3.5 text-left text-sm font-extrabold"
                  onClick={() => {
                    setMenu(false);
                    go('profile', 'me');
                  }}
                >
                  Профайл
                </button>
                <button type="button" role="menuitem" className="btn w-full" onClick={props.onSignOut}>
                  Гарах
                </button>
              </div>
            )}
          </div>
        </header>

        <div className="flex items-start gap-5">
          <nav
            aria-label="Үндсэн цэс"
            className="glass fixed inset-x-2.5 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 grid h-[70px] rounded-[35px] p-1.5 md:sticky md:inset-auto md:top-[max(30px,calc(50dvh-240px))] md:mt-20 md:flex md:h-auto md:w-[90px] md:shrink-0 md:flex-col md:gap-[5px] md:rounded-[32px] md:p-[7px]"
            style={{ gridTemplateColumns: `repeat(${sectionsFor(me.role).length}, minmax(0, 1fr))` }}
          >
            {sectionsFor(me.role).map((id) => {
              const badge = BADGE_OF[id] && props.badges ? props.badges[BADGE_OF[id]] : 0;
              const Icon = RAIL_ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(id)}
                  aria-current={props.section === id ? 'page' : undefined}
                  className={`relative flex h-14 flex-col items-center justify-center gap-1 rounded-[24px] text-[10.5px] font-extrabold transition-colors md:h-[68px] md:w-[74px] md:text-[11px] ${
                    props.section === id ? 'bg-ink text-white' : 'text-ink hover:bg-white/60'
                  }`}
                >
                  <Icon />
                  <span>{SECTION_LABELS[id]}</span>
                  {badge > 0 && (
                    <span className="absolute top-1 right-1.5 md:top-[5px] md:right-[7px]">
                      <CountBadge n={badge} />
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <main className="glass-pane flex min-w-0 flex-1 flex-col gap-4 rounded-[30px] p-3 md:rounded-[38px] md:p-[18px]">
            {props.children}
          </main>
        </div>
      </div>
    </div>
  );
}

const iconProps = { 'aria-hidden': true, className: 'h-[22px] w-[22px]', strokeWidth: 1.8 } as const;
const RAIL_ICONS: Record<SectionId, () => ReactNode> = {
  home: () => <House {...iconProps} />,
  booking: () => <CalendarDays {...iconProps} />,
  treatment: () => <ToothMark size={22} />,
  patients: () => <Users {...iconProps} />,
  payments: () => <Wallet {...iconProps} />,
  profile: () => <CircleUserRound {...iconProps} />,
};
