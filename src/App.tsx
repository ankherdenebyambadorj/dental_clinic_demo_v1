import { useSession } from './features/auth/useSession';
import { useClinic, type Clinic } from './features/clinic/useClinic';
import { PatientArea } from './features/patient-app/PatientArea';
import { ClinicHeader, ClinicPhone, GlassPage } from './features/shell/Glass';
import { StaffArea } from './features/staff/StaffArea';

/** Routes by path on the current origin: /book (public), /app (patient), / and /doctor (staff). */
export default function App() {
  const { clinic, reload } = useClinic();
  const path = window.location.pathname;
  if (path.startsWith('/book')) {
    return (
      <GlassPage>
        <div className="flex flex-col gap-6">
          <ClinicHeader clinic={clinic} />
          <ClinicPhone clinic={clinic} />
        </div>
      </GlassPage>
    );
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
