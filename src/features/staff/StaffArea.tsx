import type { Clinic } from '../clinic/useClinic';
import { SignInScreen } from '../auth/SignInScreen';
import type { Session } from '../auth/useSession';
import { ClinicHeader, GlassButton, GlassPage, SessionErrorCard } from '../shell/Glass';

export const NOT_STAFF_TEXT = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';

const ROLE_LABELS = { admin: 'Админ', reception: 'Ресепшн', doctor: 'Эмч' } as const;

/** Staff web (/ and /doctor). Only invited staff get past this screen. */
export function StaffArea({ clinic, session }: { clinic: Clinic; session: Session }) {
  if (session.state === 'loading') return <GlassPage>{null}</GlassPage>;
  if (session.state === 'error') {
    return <SessionErrorCard clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') return <SignInScreen clinic={clinic} auth={session.auth} />;

  const signOut = () => void session.auth.signOut();
  if (session.me.kind !== 'staff') return <Message clinic={clinic} text={NOT_STAFF_TEXT} onSignOut={signOut} />;

  const { staff } = session.me;
  return (
    <Message
      clinic={clinic}
      text={`Сайн байна уу${staff.fullName ? `, ${staff.fullName}` : ''}. Та ${ROLE_LABELS[staff.role]} эрхээр нэвтэрлээ.`}
      onSignOut={signOut}
    />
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
