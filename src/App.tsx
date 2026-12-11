import { areaOf, type Area } from './lib/area';
import { BookingPage } from './features/booking/BookingPage';
import { useSession } from './features/auth/useSession';
import { useClinic, type Clinic } from './features/clinic/useClinic';
import { GlassBackground } from './features/background/GlassBackground';
import { PrefsProvider, usePrefs } from './features/shell/prefs';
import { DoctorArea } from './features/doctor-app/DoctorArea';
import { PatientArea } from './features/patient-app/PatientArea';
import { StaffArea } from './features/staff/StaffArea';

/** Routes by path on the current origin: /book (public), /app (patient), /doctor (doctor), / (staff). */
export default function App() {
  return (
    <PrefsProvider>
      <Background />
      <Routes />
    </PrefsProvider>
  );
}

/** One video background behind every area; the device setting can turn it into a still image. */
function Background() {
  const { prefs } = usePrefs();
  return <GlassBackground moving={prefs.movingBackground} />;
}

function Routes() {
  const { clinic, reload } = useClinic();
  const area = areaOf(window.location.pathname);
  if (area === 'booking') return <BookingPage clinic={clinic} />;
  return <SignedInApp clinic={clinic} reloadClinic={reload} area={area} />;
}

function SignedInApp(props: {
  clinic: Clinic;
  reloadClinic: (fresh?: Partial<Clinic>) => void;
  area: Exclude<Area, 'booking'>;
}) {
  const session = useSession();
  if (props.area === 'patient') return <PatientArea clinic={props.clinic} session={session} />;
  if (props.area === 'doctor') return <DoctorArea clinic={props.clinic} session={session} />;
  return <StaffArea clinic={props.clinic} session={session} reloadClinic={props.reloadClinic} />;
}
