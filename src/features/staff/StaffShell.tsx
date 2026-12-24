import { useRef, useState, type ReactNode } from 'react';
import type { Badges } from '../../lib/types';
import { ROLE_LABELS } from '../../lib/types';
import { Bell, CalendarDays, CircleUserRound, House, Search, Users, Wallet } from 'lucide-react';
import { dayWithWeekday, isoDay } from '../../lib/format';
import { useDismiss } from '../../lib/useDismiss';
import { useMedia } from '../../lib/useMedia';
import { ClinicLogo, ToothMark } from '../shell/Glass';
import { usePrefs } from '../shell/prefs';
import { Avatar, CountBadge, Tabs } from '../shell/ui';
import { useStaff, type SectionId } from './context';
import { askPatientSearch } from './patientSearch';
import { SECTION_LABELS, sectionsFor, type Tab } from './sections';

const BADGE_OF: Partial<Record<SectionId, keyof Badges>> = {
  home: 'home',
  booking: 'flaggedBookings',
  patients: 'patients',
  payments: 'payments',
};

type Layout = 'wide' | 'rail' | 'phone';

/**
 * Staff frame after the 2-A dashboard design (docs/design/v2/): a white side bar with the clinic, the
 * sections and the signed-in user (an icon rail on tablets, a bottom bar on phones), then the page
 * title with today's date and the section's tab chips above the cards.
 */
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
  const wide = useMedia('(min-width: 1024px)');
  const tablet = useMedia('(min-width: 768px)');
  const layout: Layout = wide ? 'wide' : tablet ? 'rail' : 'phone';
  const photo = staff.find((s) => s.id === me.id)?.photoUrl ?? null;
  const name = me.fullName || me.email;
  const title = SECTION_LABELS[props.section];
  const user = (
    <UserMenu
      layout={layout}
      photo={photo}
      name={name}
      role={ROLE_LABELS[me.role]}
      onProfile={() => go('profile', 'me')}
      onSignOut={props.onSignOut}
    />
  );

  return (
    <div className={`relative min-h-dvh overflow-x-hidden text-ink ${prefs.motion3d ? 'motion-3d' : ''}`}>
      <div className="mx-auto flex max-w-[1680px] items-start gap-5 px-3 pt-3 pb-28 md:gap-6 md:px-5 md:pt-5 md:pb-8">
        {layout !== 'phone' && (
          <aside
            className={`glass sticky top-5 flex h-[calc(100dvh-40px)] shrink-0 flex-col rounded-[26px] ${
              layout === 'wide' ? 'w-[248px] p-3.5' : 'w-[88px] items-center p-2'
            }`}
          >
            <div className={`flex items-center gap-3 ${layout === 'wide' ? 'px-1.5 pt-1.5 pb-5' : 'pt-1.5 pb-4'}`}>
              <ClinicLogo clinic={clinic} size={44} />
              {layout === 'wide' && (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14.5px] font-extrabold" data-testid="clinic-name">
                    {clinic.name}
                  </span>
                  <span className="muted truncate text-xs">Удирдлагын самбар</span>
                </span>
              )}
            </div>
            <SectionNav section={props.section} badges={props.badges} layout={layout} />
            <div className="mt-auto w-full pt-3">{user}</div>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
          <header className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              {layout === 'phone' && <ClinicLogo clinic={clinic} size={40} />}
              <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-baseline md:gap-3">
                <h1 className="truncate text-[22px] leading-tight font-extrabold tracking-tight md:text-[30px]">
                  {title}
                </h1>
                {layout === 'phone' ? (
                  <span className="muted truncate text-xs" data-testid="clinic-name">
                    {clinic.name}
                  </span>
                ) : (
                  <span className="muted text-sm" data-testid="today-label">
                    {dayWithWeekday(isoDay())}
                  </span>
                )}
                {layout === 'rail' && (
                  <span className="sr-only" data-testid="clinic-name">
                    {clinic.name}
                  </span>
                )}
              </div>
              <TopTools badges={props.badges} phone={layout === 'phone'} />
              {layout === 'phone' && user}
            </div>
            <Tabs label={`${title} хэсгүүд`} tabs={props.tabs} value={props.tab} onChange={props.onTab} />
          </header>
          {layout === 'phone' && <SectionNav section={props.section} badges={props.badges} layout={layout} />}
          <main className="glass-pane flex min-w-0 flex-col gap-4">{props.children}</main>
        </div>
      </div>
    </div>
  );
}

/** Canva top right: "Өвчтөн, утас хайх" opens the patient list with the search filled, the bell opens Нүүр. */
function TopTools({ badges, phone }: { badges: Badges | null; phone: boolean }) {
  const { go } = useStaff();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const searchBox = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), searchBox);
  const pending = badges ? Object.values(badges).reduce((a, b) => a + b, 0) : 0;
  const search = (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        askPatientSearch(q.trim());
        go('patients', 'all');
        setQ('');
        setOpen(false);
      }}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-2"
      />
      <input
        className="field h-11 w-full min-w-0 rounded-full pl-10 text-sm md:w-[260px]"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Өвчтөн, утас хайх"
        aria-label="Өвчтөн, утас хайх"
      />
    </form>
  );
  return (
    <div className="flex shrink-0 items-center gap-2">
      {phone ? (
        <div ref={searchBox} className="contents">
          <button
            type="button"
            className="glass flex h-10 w-10 items-center justify-center rounded-full"
            aria-label="Өвчтөн хайх"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <Search aria-hidden className="h-[18px] w-[18px]" />
          </button>
          {open && <div className="fixed inset-x-3 top-[64px] z-50">{search}</div>}
        </div>
      ) : (
        search
      )}
      <button
        type="button"
        className="glass relative flex h-10 w-10 items-center justify-center rounded-full md:h-11 md:w-11"
        aria-label={pending > 0 ? `Мэдэгдэл, ${pending} шинэ` : 'Мэдэгдэл'}
        onClick={() => go('home')}
      >
        <Bell aria-hidden className="h-[18px] w-[18px]" />
        {pending > 0 && <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#dc2626]" />}
      </button>
    </div>
  );
}

function SectionNav(props: { section: SectionId; badges: Badges | null; layout: Layout }) {
  const { me, go } = useStaff();
  const ids = sectionsFor(me.role);
  const { layout } = props;
  const navClass = {
    wide: 'flex flex-col gap-1',
    rail: 'flex flex-col items-center gap-1.5',
    phone:
      'glass fixed inset-x-2.5 bottom-[max(10px,env(safe-area-inset-bottom))] z-40 grid h-[68px] rounded-[24px] p-1.5',
  }[layout];
  const itemClass = {
    wide: 'h-12 w-full gap-3 rounded-[16px] px-4 text-[14.5px] font-bold',
    rail: 'h-[64px] w-[72px] flex-col justify-center gap-1 rounded-[18px] text-[10.5px] font-extrabold',
    phone: 'h-14 flex-col justify-center gap-0.5 rounded-[18px] text-[10.5px] font-extrabold',
  }[layout];
  const activeClass =
    layout === 'phone' ? 'bg-[#e3eefd] text-accent-2' : 'bg-accent text-white shadow-[0_12px_24px_-14px_#2563eb]';
  return (
    <nav
      aria-label="Үндсэн цэс"
      className={navClass}
      style={layout === 'phone' ? { gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))` } : undefined}
    >
      {ids.map((id) => {
        const badge = BADGE_OF[id] && props.badges ? props.badges[BADGE_OF[id]] : 0;
        const Icon = RAIL_ICONS[id];
        const active = props.section === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex items-center transition-colors ${itemClass} ${
              active ? activeClass : 'text-ink-2 hover:bg-[#eef4fd] hover:text-ink'
            }`}
          >
            <Icon />
            <span>{SECTION_LABELS[id]}</span>
            {badge > 0 && (
              <span className={layout === 'wide' ? 'ml-auto' : 'absolute top-1 right-1.5'}>
                <CountBadge n={badge} />
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

function UserMenu(props: {
  layout: Layout;
  photo: string | null;
  name: string;
  role: string;
  onProfile: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), box);
  const { layout } = props;
  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={layout === 'wide' ? undefined : `${props.name}, ${props.role}`}
        onClick={() => setOpen((m) => !m)}
        className={`flex items-center gap-2.5 text-left ${
          layout === 'wide' ? 'w-full rounded-[18px] bg-[#f1f6fe] p-2.5 hover:bg-[#e8f0fd]' : 'rounded-full'
        }`}
        data-testid="user-chip"
      >
        <Avatar url={props.photo} name={props.name} size={layout === 'phone' ? 40 : 44} />
        {layout === 'wide' && (
          <span className="flex min-w-0 flex-col items-start gap-1">
            <span className="max-w-[150px] truncate text-[13.5px] font-extrabold">{props.name}</span>
            <span className="pill pill-info text-accent-2">{props.role}</span>
          </span>
        )}
      </button>
      {open && (
        <div
          role="menu"
          className={`glass rise absolute z-50 flex w-[260px] flex-col gap-1.5 rounded-[22px] p-2 ${
            layout === 'phone' ? 'top-full right-0 mt-2' : 'bottom-full left-0 mb-2'
          }`}
        >
          {layout !== 'wide' && (
            <span className="px-3.5 pt-1.5">
              <span className="block text-sm font-extrabold">{props.name}</span>
              <span className="muted block text-xs">{props.role}</span>
            </span>
          )}
          <button
            type="button"
            role="menuitem"
            className="glass-item min-h-12 w-full px-3.5 text-left text-sm font-extrabold"
            onClick={() => {
              setOpen(false);
              props.onProfile();
            }}
          >
            Профайл
          </button>
          <button
            type="button"
            role="menuitem"
            className="btn w-full"
            onClick={() => {
              setOpen(false);
              props.onSignOut();
            }}
          >
            Гарах
          </button>
        </div>
      )}
    </div>
  );
}

const iconProps = { 'aria-hidden': true, className: 'h-[21px] w-[21px] shrink-0', strokeWidth: 1.9 } as const;
const RAIL_ICONS: Record<SectionId, () => ReactNode> = {
  home: () => <House {...iconProps} />,
  booking: () => <CalendarDays {...iconProps} />,
  treatment: () => <ToothMark size={21} />,
  patients: () => <Users {...iconProps} />,
  payments: () => <Wallet {...iconProps} />,
  profile: () => <CircleUserRound {...iconProps} />,
};
