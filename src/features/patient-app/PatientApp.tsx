import { InstallGuideSheet, useFirstRunGuide } from './InstallGuide';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, downloadFile } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { Clinic } from '../clinic/useClinic';
import { Icon, type IconName } from '../site/Icons';
import { SiteShell } from '../site/SiteFrame';
import { Button, Card } from './ui';
import { useTabRoute } from '../mobile/useTabRoute';
import { OfflineBanner } from '../pwa/OfflineBanner';
import { OFFLINE_MESSAGE } from '../pwa/useOnline';
import { BookingsTab } from './BookingsTab';
import { PatientContext, type PatientCtx } from './context';
import type { Tab } from './HomeTab';
import { PaymentsTab } from './PaymentsTab';
import { ProfileTab } from './ProfileTab';
import { TreatmentTab } from './TreatmentTab';
import type { LinkedPatient } from './types';
import { patientSnapshot, usePatientData } from './usePatientData';

const TABS: { tab: Tab; label: string; icon: IconName }[] = [
  { tab: 'bookings', label: 'Миний цагууд', icon: 'calendar' },
  { tab: 'treatment', label: 'Эмчилгээ', icon: 'tooth' },
  { tab: 'payments', label: 'Төлбөр', icon: 'wallet' },
  { tab: 'profile', label: 'Миний профайл', icon: 'user' },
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
  const [guideOpen, closeGuide] = useFirstRunGuide();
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
      download: async (path, fileName) => downloadFile(path, live(), fileName),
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

  const showNotifications = () => {
    go('profile');
    requestAnimationFrame(() => document.getElementById('notifications')?.scrollIntoView({ block: 'start' }));
  };
  const siteUser = state.kind === 'ready' ? { name: state.data.patient.fullName, href: '/app/profile' } : undefined;

  return (
    <SiteShell clinic={clinic} active={null} user={siteUser} stickyBook={false}>
      <div className="s-wrap s-app">
        <nav className="s-card s-app-menu" aria-label="Өвчтөний цэс">
          {state.kind === 'ready' && (
            <div className="s-row" style={{ padding: '0 8px 12px' }}>
              <span className="s-avatar">
                <Icon name="user" size={18} />
              </span>
              <span style={{ minWidth: 0 }}>
                <span className="s-b s-small" style={{ display: 'block' }}>
                  {state.data.patient.fullName}
                </span>
                <span className="s-tiny s-mu">{state.data.patient.phone}</span>
              </span>
            </div>
          )}
          <hr />
          {TABS.map((t) => (
            <button
              key={t.tab}
              type="button"
              aria-current={tab === t.tab ? 'page' : undefined}
              onClick={() => go(t.tab)}
            >
              <Icon name={t.icon} size={18} />
              {t.label}
            </button>
          ))}
          <button type="button" onClick={showNotifications}>
            <Icon name="bell" size={18} />
            Мэдэгдэл
          </button>
          <hr />
          {ctx && (
            <button type="button" onClick={ctx.signOut}>
              <Icon name="out" size={18} />
              Гарах
            </button>
          )}
        </nav>
        <div className="s-app-main">
          <div className="s-app-chips" role="group" aria-label="Өвчтөний цэс">
            {TABS.map((t) => (
              <button
                key={t.tab}
                type="button"
                className="s-chip"
                aria-pressed={tab === t.tab}
                aria-current={tab === t.tab ? 'page' : undefined}
                onClick={() => go(t.tab)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {(!online || savedAt) && state.kind === 'ready' && <OfflineBanner savedAt={savedAt} />}
          {state.kind === 'loading' && <p className="s-mu">Ачаалж байна…</p>}
          {state.kind === 'error' && (
            <Card>
              <p role="alert">{state.message}</p>
              <Button className="s-btn-block" onClick={() => void reload()}>
                Дахин оролдох
              </Button>
            </Card>
          )}
          {ctx && (
            <PatientContext.Provider value={ctx}>
              {tab === 'bookings' && <BookingsTab startNew={newBooking} onNewDone={() => setNewBooking(false)} />}
              {tab === 'treatment' && <TreatmentTab />}
              {tab === 'payments' && <PaymentsTab />}
              {tab === 'profile' && <ProfileTab />}
              {guideOpen && <InstallGuideSheet onClose={closeGuide} />}
            </PatientContext.Provider>
          )}
        </div>
      </div>
    </SiteShell>
  );
}
