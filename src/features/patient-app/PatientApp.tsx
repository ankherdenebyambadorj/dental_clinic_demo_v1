import { CalendarDays, House, Stethoscope, UserRound, Wallet } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { Clinic } from '../clinic/useClinic';
import { OfflineBanner } from '../pwa/OfflineBanner';
import { OFFLINE_MESSAGE } from '../pwa/useOnline';
import { BookingsTab } from './BookingsTab';
import { PatientContext, type PatientCtx } from './context';
import { HomeTab, type Tab } from './HomeTab';
import { PaymentsTab } from './PaymentsTab';
import { ProfileTab } from './ProfileTab';
import { TreatmentTab } from './TreatmentTab';
import type { LinkedPatient } from './types';
import { patientSnapshot, usePatientData } from './usePatientData';
import { Button, Card } from './ui';

const TABS: { tab: Tab; label: string; icon: ReactNode }[] = [
  { tab: 'home', label: 'Нүүр', icon: <House className="h-5 w-5" /> },
  { tab: 'bookings', label: 'Захиалга', icon: <CalendarDays className="h-5 w-5" /> },
  { tab: 'treatment', label: 'Эмчилгээ', icon: <Stethoscope className="h-5 w-5" /> },
  { tab: 'payments', label: 'Төлбөр', icon: <Wallet className="h-5 w-5" /> },
  { tab: 'profile', label: 'Профайл', icon: <UserRound className="h-5 w-5" /> },
];

function tabFromPath(pathname: string): Tab {
  const name = pathname.replace(/^\/app\/?/, '').split('/')[0];
  return TABS.some((t) => t.tab === name) ? (name as Tab) : 'home';
}

const offline = () => new ApiError(0, 'offline', OFFLINE_MESSAGE);

/**
 * The signed-in, linked patient app. `token` is null when the server could not be reached at
 * start-up and the saved copy is shown; the page reloads once the network is back.
 */
export function PatientApp(props: {
  clinic: Clinic;
  token: string | null;
  patient: LinkedPatient;
  auth: AuthClient | null;
}) {
  const { clinic, token, patient, auth } = props;
  const { state, online, reload, update } = usePatientData(token, patient, clinic);
  const [tab, setTab] = useState<Tab>(() => tabFromPath(window.location.pathname));
  const [newBooking, setNewBooking] = useState(false);
  const [offlineCopyEnabled, setCopyEnabled] = useState(patientSnapshot.isEnabled());
  const [user, setUser] = useState<{ email: string; pictureUrl: string | null } | null>(null);

  useEffect(() => {
    auth?.getUser().then(setUser, () => setUser(null));
  }, [auth]);

  useEffect(() => {
    // Saved copy without a session: start again once the network comes back (not on every render,
    // or a reachable network with a down server would reload forever).
    if (token) return;
    const restart = () => window.location.reload();
    window.addEventListener('online', restart);
    return () => window.removeEventListener('online', restart);
  }, [token]);

  useEffect(() => {
    const onPop = () => setTab(tabFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((next: Tab, startNew = false) => {
    setNewBooking(startNew);
    setTab(next);
    const path = next === 'home' ? '/app' : `/app/${next}`;
    if (window.location.pathname !== path) window.history.pushState(null, '', path);
    window.scrollTo(0, 0);
  }, []);

  const savedAt = state.kind === 'ready' ? state.savedAt : null;
  const canChange = Boolean(token) && online && !savedAt;

  const ctx = useMemo<PatientCtx | null>(() => {
    if (state.kind !== 'ready') return null;
    const live = () => {
      if (!token || !navigator.onLine) throw offline();
      return token;
    };
    return {
      clinic,
      data: state.data,
      canChange,
      savedAt,
      reload,
      update,
      read: async (path) => api(path, { token: live() }),
      change: async (path, body, method = 'POST') => api(path, { token: live(), body, method }),
      download: async (path, fileName) => {
        const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${live()}` } });
        if (!res.ok) {
          const e = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
          throw new ApiError(res.status, e.code ?? 'network', e.message ?? 'Татаж чадсангүй. Дахин оролдоно уу.');
        }
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
      offlineCopyEnabled,
      setOfflineCopyEnabled: (on) => {
        patientSnapshot.setEnabled(on);
        if (on) patientSnapshot.save(patient.id, { clinic, data: state.data });
        setCopyEnabled(on);
      },
      signOut: () => {
        patientSnapshot.clear();
        if (auth) void auth.signOut();
        else window.location.reload();
      },
      email: user?.email ?? null,
      pictureUrl: user?.pictureUrl ?? null,
    };
  }, [state, token, clinic, canChange, savedAt, reload, update, offlineCopyEnabled, patient.id, auth, user]);

  return (
    <div className="min-h-dvh bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400 text-white">
      <div className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-white/25 blur-3xl" />
      <div className="pointer-events-none fixed -right-16 -bottom-24 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl" />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/20 bg-white/10 px-4 py-3 backdrop-blur-xl">
          {clinic.logoUrl ? (
            <img src={clinic.logoUrl} alt="" className="h-9 w-9 rounded-xl bg-white/80 object-contain p-0.5" />
          ) : (
            <div aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/25 text-xl">
              🦷
            </div>
          )}
          <h1 className="truncate text-lg font-semibold" data-testid="clinic-name">
            {clinic.name}
          </h1>
        </header>
        <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-28">
          {(!online || savedAt) && state.kind === 'ready' && <OfflineBanner savedAt={savedAt} />}
          {state.kind === 'loading' && <p className="text-center text-white/80">Ачаалж байна…</p>}
          {state.kind === 'error' && (
            <Card>
              <p role="alert">{state.message}</p>
              <Button className="mt-4 w-full" onClick={() => void reload()}>
                Дахин оролдох
              </Button>
            </Card>
          )}
          {ctx && (
            <PatientContext.Provider value={ctx}>
              {tab === 'home' && <HomeTab go={go} />}
              {tab === 'bookings' && <BookingsTab startNew={newBooking} onNewDone={() => setNewBooking(false)} />}
              {tab === 'treatment' && <TreatmentTab />}
              {tab === 'payments' && <PaymentsTab />}
              {tab === 'profile' && <ProfileTab />}
            </PatientContext.Provider>
          )}
        </main>
        <nav
          aria-label="Цэс"
          className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md justify-around border-t border-white/20 bg-white/15 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
        >
          {TABS.map((t) => (
            <button
              key={t.tab}
              type="button"
              aria-current={tab === t.tab ? 'page' : undefined}
              onClick={() => go(t.tab)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-xs ${tab === t.tab ? 'bg-white/25 font-semibold' : 'text-white/85'}`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
