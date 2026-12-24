import { CalendarDays, Stethoscope, Sun, UserRound } from 'lucide-react';
import { useLiveUpdates } from '../../lib/live';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, downloadFile } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { Clinic } from '../clinic/useClinic';
import { MobileFrame, type FrameTab } from '../mobile/MobileFrame';
import { Button, Card } from '../mobile/ui';
import { useTabRoute } from '../mobile/useTabRoute';
import { OfflineBanner } from '../pwa/OfflineBanner';
import { OFFLINE_MESSAGE } from '../pwa/useOnline';
import { tokenClient } from '../team-desk/client';
import { useClockedSignOut } from '../team-desk/ClockedSignOut';
import { DoctorContext, type DoctorCtx } from './context';
import { PatientsTab } from './PatientsTab';
import { ProfileTab } from './ProfileTab';
import { ScheduleTab } from './ScheduleTab';
import { TodayTab } from './TodayTab';
import { doctorSnapshot, useDoctorData } from './useDoctorData';

type Tab = 'today' | 'schedule' | 'patients' | 'profile';

const TABS: FrameTab<Tab>[] = [
  { tab: 'today', label: 'Өнөөдөр', icon: <Sun className="h-5 w-5" /> },
  { tab: 'schedule', label: 'Хуваарь', icon: <CalendarDays className="h-5 w-5" /> },
  { tab: 'patients', label: 'Өвчтөн', icon: <Stethoscope className="h-5 w-5" /> },
  { tab: 'profile', label: 'Профайл', icon: <UserRound className="h-5 w-5" /> },
];
const TAB_NAMES = TABS.map((t) => t.tab);

const offline = () => new ApiError(0, 'offline', OFFLINE_MESSAGE);

/**
 * The signed-in doctor's app. `token` is null when the server could not be reached at
 * start-up and the saved copy is shown; the page reloads once the network is back.
 */
export function DoctorApp(props: { clinic: Clinic; token: string | null; doctorId: string; auth: AuthClient | null }) {
  const { clinic, token, doctorId, auth } = props;
  const { state, online, reload } = useDoctorData(token, doctorId, clinic);
  // Changes made by reception or an admin show here without a reload.
  useLiveUpdates(token);
  const [tab, setTab] = useTabRoute('/doctor', TAB_NAMES);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [offlineCopyEnabled, setCopyEnabled] = useState(doctorSnapshot.isEnabled());

  useEffect(() => {
    // Saved copy without a session: start again once the network comes back.
    if (token) return;
    const restart = () => window.location.reload();
    window.addEventListener('online', restart);
    return () => window.removeEventListener('online', restart);
  }, [token]);

  const go = useCallback(
    (next: Tab) => {
      if (next !== 'patients') setPatientId(null);
      setTab(next);
    },
    [setTab],
  );

  // Signing out records «Явлаа» at the clinic first (see useClockedSignOut).
  const clockClient = useMemo(() => (token ? tokenClient(token) : null), [token]);
  const plainSignOut = useCallback(() => {
    doctorSnapshot.clear();
    if (auth) void auth.signOut();
    else window.location.reload();
  }, [auth]);
  const clocked = useClockedSignOut(clockClient, plainSignOut);
  const startSignOut = clocked.start;

  const savedAt = state.kind === 'ready' ? state.savedAt : null;
  const canChange = Boolean(token) && online && !savedAt;

  // Stable while the token stays the same: a live reload of the doctor's data must not make open
  // sheets (a visit being written) load their own data again and lose what was typed.
  const calls = useMemo(() => {
    const signedIn = () => {
      if (!token || !navigator.onLine) throw offline();
      return token;
    };
    const read: DoctorCtx['read'] = async (path) => api(path, { token: signedIn() });
    const change: DoctorCtx['change'] = async (path, body, method = 'POST') =>
      api(path, { token: signedIn(), body, method });
    const download: DoctorCtx['download'] = async (path, fileName) => downloadFile(path, signedIn(), fileName);
    const upload: DoctorCtx['upload'] = async (path, file) => {
      const form = new FormData();
      form.append('file', file);
      return api(path, { token: signedIn(), formData: form });
    };
    return { read, change, download, upload };
  }, [token]);

  const ctx = useMemo<DoctorCtx | null>(() => {
    if (state.kind !== 'ready') return null;
    return {
      clinic,
      data: state.data,
      canChange,
      savedAt,
      reload,
      ...calls,
      openPatient: (id) => {
        setPatientId(id);
        setTab('patients');
      },
      offlineCopyEnabled,
      setOfflineCopyEnabled: (on) => {
        doctorSnapshot.setEnabled(on);
        if (on) doctorSnapshot.save(doctorId, { clinic, data: state.data });
        setCopyEnabled(on);
      },
      signOut: () => void startSignOut(),
    };
  }, [state, calls, clinic, canChange, savedAt, reload, offlineCopyEnabled, doctorId, startSignOut, setTab]);

  return (
    <MobileFrame clinic={clinic} badge="Эмч" tabs={TABS} current={tab} onTab={go}>
      {clocked.dialog}
      {(!online || savedAt) && state.kind === 'ready' && <OfflineBanner savedAt={savedAt} />}
      {state.kind === 'loading' && <p className="text-center text-ink-2">Ачаалж байна…</p>}
      {state.kind === 'error' && (
        <Card>
          <p role="alert">{state.message}</p>
          <Button className="mt-4 w-full" onClick={() => void reload()}>
            Дахин оролдох
          </Button>
        </Card>
      )}
      {ctx && (
        <DoctorContext.Provider value={ctx}>
          {tab === 'today' && <TodayTab />}
          {tab === 'schedule' && <ScheduleTab />}
          {tab === 'patients' && <PatientsTab patientId={patientId} onOpen={setPatientId} />}
          {tab === 'profile' && <ProfileTab />}
        </DoctorContext.Provider>
      )}
    </MobileFrame>
  );
}
