import type { Clinic } from '../clinic/useClinic';
import { SignInScreen } from '../auth/SignInScreen';
import type { Session } from '../auth/useSession';
import { ClinicHeader, GlassButton, GlassPage, LoadingCard, SessionErrorCard } from '../shell/Glass';
import { ToastProvider } from '../shell/toast';
import { PhoneUpload, uploadTokenOf } from '../patients/PhoneUpload';
import { StaffApp } from './StaffApp';

export const NOT_STAFF_TEXT = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';

/** Staff web (/). Only invited staff get past this screen. */
export function StaffArea({
  clinic,
  session,
  reloadClinic,
}: {
  clinic: Clinic;
  session: Session;
  reloadClinic: (fresh?: Partial<Clinic>) => void;
}) {
  if (session.state === 'loading') return <LoadingCard />;
  if (session.state === 'error') {
    return <SessionErrorCard clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') return <SignInScreen clinic={clinic} auth={session.auth} />;

  const signOut = () => void session.auth.signOut();
  if (session.me.kind !== 'staff') return <Message clinic={clinic} text={NOT_STAFF_TEXT} onSignOut={signOut} />;

  const uploadLink = uploadTokenOf(window.location.pathname);
  if (uploadLink) return <PhoneUpload clinic={clinic} token={session.token} link={uploadLink} />;

  return (
    <ToastProvider>
      <StaffApp
        me={session.me.staff}
        token={session.token}
        clinic={clinic}
        reloadClinic={reloadClinic}
        refreshMe={session.refresh}
        onSignOut={signOut}
      />
    </ToastProvider>
  );
}

function Message({ clinic, text, onSignOut }: { clinic: Clinic; text: string; onSignOut?: () => void }) {
  return (
    <GlassPage>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={clinic} />
        <p className="text-center" role="status">
          {text}
        </p>
        {onSignOut && (
          <GlassButton variant="ghost" onClick={onSignOut}>
            Гарах
          </GlassButton>
        )}
      </div>
    </GlassPage>
  );
}
