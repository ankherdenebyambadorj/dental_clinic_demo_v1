import type { Session } from '../auth/useSession';
import { SignInScreen } from '../auth/SignInScreen';
import type { Clinic } from '../clinic/useClinic';
import { useInstallableArea } from '../pwa/installable';
import { ClinicHeader, GlassButton, GlassPage, SessionErrorCard } from '../shell/Glass';
import { DoctorApp } from './DoctorApp';
import { doctorSnapshot } from './useDoctorData';

export const NOT_DOCTOR_TEXT = 'Эмчийн апп зөвхөн эмчид зориулагдсан. Ажилтны вебийг нээнэ үү.';

/** Doctor app (/doctor): Google sign-in, doctors only, then the tabs. Installable. */
export function DoctorArea({ clinic, session }: { clinic: Clinic; session: Session }) {
  useInstallableArea('/doctor');
  if (session.state === 'loading') return <GlassPage>{null}</GlassPage>;
  if (session.state === 'error') {
    // No server at start-up (usually offline): show the saved copy read-only if there is one.
    const copy = doctorSnapshot.load();
    if (copy) return <DoctorApp clinic={copy.value.clinic} token={null} doctorId={copy.owner} auth={null} />;
    return <SessionErrorCard clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') return <SignInScreen clinic={clinic} auth={session.auth} />;

  const { me, auth } = session;
  if (me.kind === 'staff' && me.staff.role === 'doctor') {
    return <DoctorApp clinic={clinic} token={session.token} doctorId={me.staff.id} auth={auth} />;
  }
  const signOut = () => {
    doctorSnapshot.clear();
    void auth.signOut();
  };
  return (
    <GlassPage>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={clinic} />
        <p className="text-center" role="status">
          {NOT_DOCTOR_TEXT}
        </p>
        {me.kind === 'staff' && (
          <a
            href="/"
            className="flex w-full items-center justify-center rounded-2xl bg-white px-5 py-3 font-medium text-slate-800 shadow-lg hover:bg-white/90"
          >
            Ажилтны веб
          </a>
        )}
        <GlassButton variant="ghost" onClick={signOut}>
          Гарах
        </GlassButton>
      </div>
    </GlassPage>
  );
}
