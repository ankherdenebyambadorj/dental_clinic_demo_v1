import { areaOf, legacyStaffUrl, tvToken, type Area } from './lib/area';
import { BookingPage } from './features/booking/BookingPage';
import { useSession } from './features/auth/useSession';
import { useClinic, type Clinic } from './features/clinic/useClinic';
import { GlassBackground } from './features/background/GlassBackground';
import { PrefsProvider, usePrefs } from './features/shell/prefs';
import { DoctorArea } from './features/doctor-app/DoctorArea';
import { PatientArea } from './features/patient-app/PatientArea';
import { SiteApp } from './features/site/SiteApp';
import { StaffArea } from './features/staff/StaffArea';
import { TvPage } from './features/team-desk/TvPage';

/**
 * Routes by path on the current origin: the public website (/ and its pages), /book (public booking),
 * /app (patient), /doctor (doctor), /staff (staff), /tv/<token> (waiting room screen).
 */
export default function App() {
  const moved = legacyStaffUrl(window.location.pathname, window.location.hash);
  if (moved) {
    window.location.replace(moved);
    return null;
  }
  const area = areaOf(window.location.pathname);
  const publicPage = area === 'site' || area === 'booking';
  return (
    <PrefsProvider>
      {!publicPage && <Background />}
      <Routes area={area} />
    </PrefsProvider>
  );
}

/** One video background behind the signed-in apps; the device setting can turn it into a still image. */
function Background() {
  const { prefs } = usePrefs();
  return <GlassBackground moving={prefs.movingBackground} />;
}

function Routes({ area }: { area: Area }) {
  const { clinic, reload } = useClinic();
  if (area === 'site') return <SiteApp clinic={clinic} />;
  if (area === 'booking') return <BookingPage clinic={clinic} />;
  if (area === 'tv') return <TvPage token={tvToken(window.location.pathname)} clinicName={clinic.name} />;
  return <SignedInApp clinic={clinic} reloadClinic={reload} area={area} />;
}

function SignedInApp(props: {
  clinic: Clinic;
  reloadClinic: (fresh?: Partial<Clinic>) => void;
  area: Exclude<Area, 'booking' | 'site' | 'tv'>;
}) {
  const session = useSession();
  if (props.area === 'patient') return <PatientArea clinic={props.clinic} session={session} />;
  if (props.area === 'doctor') return <DoctorArea clinic={props.clinic} session={session} />;
  return <StaffArea clinic={props.clinic} session={session} reloadClinic={props.reloadClinic} />;
}
