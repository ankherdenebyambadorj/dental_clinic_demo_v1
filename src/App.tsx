import { BookingPage } from './features/booking/BookingPage';
import { useSession } from './features/auth/useSession';
import { useClinic, type Clinic } from './features/clinic/useClinic';
import { PatientArea } from './features/patient-app/PatientArea';
import { StaffArea } from './features/staff/StaffArea';

/** Routes by path on the current origin: /book (public), /app (patient), / and /doctor (staff). */
export default function App() {
  const { clinic, reload } = useClinic();
  const path = window.location.pathname;
  if (path.startsWith('/book')) {
    return <BookingPage clinic={clinic} />;
  }
  return <SignedInApp clinic={clinic} reloadClinic={reload} patient={path.startsWith('/app')} />;
}

function SignedInApp(props: { clinic: Clinic; reloadClinic: (fresh?: Partial<Clinic>) => void; patient: boolean }) {
  const session = useSession();
  return props.patient ? (
    <PatientArea clinic={props.clinic} session={session} />
  ) : (
    <StaffArea clinic={props.clinic} session={session} reloadClinic={props.reloadClinic} />
  );
}
