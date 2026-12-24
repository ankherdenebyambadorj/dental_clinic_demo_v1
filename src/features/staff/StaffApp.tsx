import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveUpdates } from '../../lib/live';
import { useApi } from '../../lib/useApi';
import type { Badges, Branch, DirectoryStaff, Room, Service, StaffMe } from '../../lib/types';
import type { Clinic } from '../clinic/useClinic';
import { BookingSection } from '../booking/BookingSection';
import { HomeSection } from '../home/HomeSection';
import { PatientsSection } from '../patients/PatientsSection';
import { PaymentsSection } from '../payments/PaymentsSection';
import { ProfileSection } from '../profile/ProfileSection';
import { TreatmentSection } from '../treatment/TreatmentSection';
import { StaffContext, type SectionId, type StaffCtx } from './context';
import { sectionsFor, tabsFor } from './sections';
import { StaffShell } from './StaffShell';
import { useRequestAlert } from './useRequestAlert';
import { tokenClient } from '../team-desk/client';
import { useClockedSignOut } from '../team-desk/ClockedSignOut';
import { usePrefs } from '../shell/prefs';
import { FirstWorkHoursDialog } from '../team-desk/WorkHours';

type Route = { section: SectionId; tab: string; detail: string };

function readHash(): Partial<Route> {
  const [section, tab, detail] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { section: section as SectionId, tab, detail: detail ? decodeURIComponent(detail) : '' };
}

export function StaffApp(props: {
  me: StaffMe;
  token: string;
  clinic: Clinic;
  reloadClinic: (fresh?: Partial<Clinic>) => void;
  refreshMe: () => void;
  onSignOut: () => void;
}) {
  const { me, token } = props;
  // Changes made on any other screen show here without a reload.
  useLiveUpdates(token);
  const rooms = useApi<{ rooms: Room[] }>('/rooms', token);
  const branches = useApi<{ branches: Branch[] }>('/branches', token);
  const services = useApi<{ services: Service[] }>('/services', token);
  const staff = useApi<{ staff: DirectoryStaff[] }>('/staff-directory', token);
  const badges = useApi<Badges>('/badges', token);
  const clockClient = useMemo(() => tokenClient(token), [token]);
  const { prefs } = usePrefs();
  const watchesRequests = me.role !== 'doctor';
  // New ⚠️ online bookings arrive without anyone clicking: ask again every 30 seconds.
  const reloadBadges = badges.reload;
  useEffect(() => {
    const timer = setInterval(reloadBadges, 30_000);
    return () => clearInterval(timer);
  }, [reloadBadges]);
  useRequestAlert(watchesRequests ? badges.data?.flaggedBookings : undefined, props.clinic.name, prefs.requestSound);
  const allowed = sectionsFor(me.role);

  const roomTabs = useMemo(
    () =>
      (rooms.data?.rooms ?? [])
        .filter((r) => r.active && (!me.branchId || r.branchId === me.branchId))
        .map((r) => ({ id: r.id, label: r.name })),
    [rooms.data, me.branchId],
  );

  const resolve = useCallback(
    (want: Partial<Route>): Route => {
      const section = want.section && allowed.includes(want.section) ? want.section : 'home';
      const tabs = tabsFor(section, me.role, roomTabs);
      const tab = tabs.some((t) => t.id === want.tab) ? (want.tab as string) : (tabs[0]?.id ?? '');
      return { section, tab, detail: want.detail ?? '' };
    },
    [allowed, me.role, roomTabs],
  );

  // The wanted route is kept as read; room tabs arrive later, so it is resolved on every render.
  const [wanted, setWanted] = useState<Partial<Route>>(readHash);
  const route = useMemo(() => resolve(wanted), [resolve, wanted]);
  useEffect(() => {
    const onHash = () => setWanted(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((section: SectionId, tab?: string, detail?: string) => {
    const hash = `#/${section}${tab ? `/${tab}` : ''}${detail ? `/${encodeURIComponent(detail)}` : ''}`;
    if (window.location.hash === hash) setWanted({ section, tab, detail });
    else window.location.hash = hash;
  }, []);

  const reloadLists = useCallback(() => {
    rooms.reload();
    branches.reload();
    services.reload();
    staff.reload();
  }, [rooms, branches, services, staff]);

  const ctx: StaffCtx = {
    me,
    token,
    clinic: props.clinic,
    reloadClinic: props.reloadClinic,
    refreshMe: props.refreshMe,
    rooms: rooms.data?.rooms ?? [],
    branches: branches.data?.branches ?? [],
    services: services.data?.services ?? [],
    staff: staff.data?.staff ?? [],
    reloadLists,
    refreshBadges: badges.reload,
    go,
  };

  const clockedSignOut = useClockedSignOut(clockClient, props.onSignOut);

  const section = {
    home: <HomeSection tab={route.tab} />,
    booking: <BookingSection tab={route.tab} detail={route.detail} />,
    treatment: <TreatmentSection tab={route.tab} />,
    patients: <PatientsSection tab={route.tab} detail={route.detail} />,
    payments: <PaymentsSection tab={route.tab} detail={route.detail} />,
    profile: <ProfileSection tab={route.tab} />,
  }[route.section];

  return (
    <StaffContext.Provider value={ctx}>
      {clockedSignOut.dialog}
      <StaffShell
        section={route.section}
        tabs={tabsFor(route.section, me.role, roomTabs)}
        tab={route.tab}
        onTab={(id) => go(route.section, id)}
        badges={badges.data}
        onSignOut={() => void clockedSignOut.start()}
      >
        {section}
      </StaffShell>
      <FirstWorkHoursDialog />
    </StaffContext.Provider>
  );
}
