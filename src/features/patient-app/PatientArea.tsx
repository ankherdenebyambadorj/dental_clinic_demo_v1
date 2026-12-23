import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import { usePatientSignInOptions } from '../auth/useCodeSignIn';
import type { Session } from '../auth/useSession';
import type { Clinic } from '../clinic/useClinic';
import { useInstallableArea } from '../pwa/installable';
import { AuthButton, AuthError, AuthLoading, AuthPage, AuthPhone } from './AuthPage';
import { CodeLinkScreen } from './CodeSignIn';
import { PatientApp } from './PatientApp';
import { PatientSignIn, PhoneCodeScreen, pendingPhone } from './PhoneSignIn';
import { patientSnapshot } from './usePatientData';

export const LINK_PENDING_TEXT = 'Бүртгэл холбогдохыг хүлээж байна';

/** Patient app (/app): phone + SMS code (or reception's code) sign-in, then the tabs. Installable. */
export function PatientArea({ clinic, session }: { clinic: Clinic; session: Session }) {
  useInstallableArea('/app');
  const signInOptions = usePatientSignInOptions();
  if (session.state === 'loading') return <AuthLoading clinic={clinic} />;
  if (session.state === 'error') {
    // No server at start-up (usually offline): show the saved copy read-only if there is one.
    const copy = patientSnapshot.load();
    if (copy) {
      return <PatientApp clinic={copy.value.clinic} token={null} patient={copy.value.data.patient} auth={null} />;
    }
    return <AuthError clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') {
    if (!signInOptions) return <AuthLoading clinic={clinic} />;
    return <PatientSignIn clinic={clinic} auth={session.auth} options={signInOptions} />;
  }

  const signOut = () => {
    patientSnapshot.clear();
    void session.auth.signOut();
  };
  const { me } = session;
  if (me.kind === 'staff') {
    return <Card clinic={clinic} text="Ажилтны бүртгэлээр үйлчлүүлэгчийн апп ашиглах боломжгүй." onSignOut={signOut} />;
  }
  if (me.kind === 'patient' && me.status === 'pending') return <PendingCard clinic={clinic} onSignOut={signOut} />;
  if (me.kind === 'none' && me.anonymous) {
    const phone = pendingPhone();
    if (phone) {
      return (
        <PhoneCodeScreen
          clinic={clinic}
          token={session.token}
          phone={phone}
          onDone={session.refresh}
          onSignOut={signOut}
        />
      );
    }
    return <CodeLinkScreen clinic={clinic} token={session.token} onDone={session.refresh} onSignOut={signOut} />;
  }
  if (me.kind === 'patient' && me.status === 'linked' && me.patient) {
    return <PatientApp clinic={clinic} token={session.token} patient={me.patient} auth={session.auth} />;
  }
  return (
    <LinkForm
      clinic={clinic}
      token={session.token}
      rejected={me.kind === 'patient'}
      onDone={session.refresh}
      onSignOut={signOut}
    />
  );
}

/** Until reception links the account: no patient data, only the booking page. */
function PendingCard({ clinic, onSignOut }: { clinic: Clinic; onSignOut: () => void }) {
  return (
    <AuthPage clinic={clinic}>
      <div className="flex flex-col gap-6">
        <p className="text-center" role="status">
          {LINK_PENDING_TEXT}
        </p>
        <a href="/book" className="s-btn s-btn-block">
          Цаг захиалах
        </a>
        <AuthPhone clinic={clinic} />
        <AuthButton variant="ghost" onClick={onSignOut}>
          Гарах
        </AuthButton>
      </div>
    </AuthPage>
  );
}

function LinkForm(props: {
  clinic: Clinic;
  token: string;
  rejected: boolean;
  onDone: () => void;
  onSignOut: () => void;
}) {
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/me/patient-link', { token: props.token, body: { phone, fullName } });
      props.onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    }
  };

  const input = 's-field';
  return (
    <AuthPage clinic={props.clinic}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <p className="s-small s-mu" style={{ textAlign: 'center' }}>
          {props.rejected
            ? 'Таны өмнөх хүсэлт баталгаажаагүй. Мэдээллээ шалгаад дахин илгээнэ үү.'
            : 'Эмнэлэгт бүртгэлтэй утасны дугаараа оруулна уу. Ресепшн баталгаажуулсны дараа өөрийн мэдээллээ харна.'}
        </p>
        <input
          className={input}
          placeholder="Овог нэр"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
        <input
          className={input}
          placeholder="Утасны дугаар (8 орон)"
          inputMode="numeric"
          maxLength={8}
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
        />
        {error && (
          <p role="alert" className="s-alert">
            {error}
          </p>
        )}
        <AuthButton type="submit" onClick={() => undefined}>
          Илгээх
        </AuthButton>
      </form>
      <div className="mt-6 flex flex-col gap-4 border-t border-[var(--s-line)] pt-6">
        <AuthButton variant="ghost" onClick={props.onSignOut}>
          Гарах
        </AuthButton>
      </div>
    </AuthPage>
  );
}

function Card(props: { clinic: Clinic; text: string; onSignOut?: () => void }) {
  return (
    <AuthPage clinic={props.clinic}>
      <div className="flex flex-col gap-6">
        <p className="text-center" role="status">
          {props.text}
        </p>
        {props.onSignOut && (
          <AuthButton variant="ghost" onClick={props.onSignOut}>
            Гарах
          </AuthButton>
        )}
      </div>
    </AuthPage>
  );
}
