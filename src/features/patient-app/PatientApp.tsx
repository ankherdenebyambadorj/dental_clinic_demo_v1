import { CalendarDays, House, Stethoscope, UserRound, Wallet } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { Clinic } from '../clinic/useClinic';
import { MobileFrame, type FrameTab } from '../mobile/MobileFrame';
import { Button, Card } from '../mobile/ui';
import { useTabRoute } from '../mobile/useTabRoute';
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

const TABS: FrameTab<Tab>[] = [
  { tab: 'home', label: 'Нүүр', icon: <House className="h-5 w-5" /> },
  { tab: 'bookings', label: 'Захиалга', icon: <CalendarDays className="h-5 w-5" /> },
  { tab: 'treatment', label: 'Эмчилгээ', icon: <Stethoscope className="h-5 w-5" /> },
  { tab: 'payments', label: 'Төлбөр', icon: <Wallet className="h-5 w-5" /> },
  { tab: 'profile', label: 'Профайл', icon: <UserRound className="h-5 w-5" /> },
];

const TAB_NAMES = TABS.map((t) => t.tab);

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
  const [tab, setTab] = useTabRoute('/app', TAB_NAMES);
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

  const go = useCallback(
    (next: Tab, startNew = false) => {
      setNewBooking(startNew);
      setTab(next);
    },
    [setTab],
  );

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
    <MobileFrame clinic={clinic} tabs={TABS} current={tab} onTab={(t) => go(t)}>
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
    </MobileFrame>
  );
}
