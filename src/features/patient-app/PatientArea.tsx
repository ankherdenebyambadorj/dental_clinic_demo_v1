import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import { usePatientSignInOptions } from '../auth/useCodeSignIn';
import type { Session } from '../auth/useSession';
import type { Clinic } from '../clinic/useClinic';
import { useInstallableArea } from '../pwa/installable';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { ClinicHeader, ClinicPhone, GlassButton, GlassPage, LoadingCard, SessionErrorCard } from '../shell/Glass';
import { CodeLinkScreen } from './CodeSignIn';
import { PatientApp } from './PatientApp';
import { PatientSignIn, PhoneCodeScreen, pendingPhone } from './PhoneSignIn';
import { patientSnapshot } from './usePatientData';

export const LINK_PENDING_TEXT = 'Бүртгэл холбогдохыг хүлээж байна';

/** Patient app (/app): phone + SMS code (or reception's code) sign-in, then the tabs. Installable. */
export function PatientArea({ clinic, session }: { clinic: Clinic; session: Session }) {
  useInstallableArea('/app');
  const signInOptions = usePatientSignInOptions();
  if (session.state === 'loading') return <LoadingCard />;
  if (session.state === 'error') {
    // No server at start-up (usually offline): show the saved copy read-only if there is one.
    const copy = patientSnapshot.load();
    if (copy) {
      return <PatientApp clinic={copy.value.clinic} token={null} patient={copy.value.data.patient} auth={null} />;
    }
    return <SessionErrorCard clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') {
    if (!signInOptions) return <LoadingCard />;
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
    <GlassPage corner={<ThemeSwitch />}>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={clinic} />
        <p className="text-center" role="status">
          {LINK_PENDING_TEXT}
        </p>
        <a href="/book" className="btn btn-lg w-full">
          Цаг захиалах
        </a>
        <ClinicPhone clinic={clinic} />
        <GlassButton variant="ghost" onClick={onSignOut}>
          Гарах
        </GlassButton>
      </div>
    </GlassPage>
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

  const input = 'field min-h-12 text-[15px]';
  return (
    <GlassPage corner={<ThemeSwitch />}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <ClinicHeader clinic={props.clinic} />
        <p className="muted text-center text-sm">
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
          <p role="alert" className="note-bad text-center text-sm">
            {error}
          </p>
        )}
        <GlassButton type="submit" onClick={() => undefined}>
          Илгээх
        </GlassButton>
      </form>
      <div className="mt-6 flex flex-col gap-4 border-t border-ink/10 pt-6">
        <GlassButton variant="ghost" onClick={props.onSignOut}>
          Гарах
        </GlassButton>
      </div>
    </GlassPage>
  );
}

function Card(props: { clinic: Clinic; text: string; onSignOut?: () => void }) {
  return (
    <GlassPage corner={<ThemeSwitch />}>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={props.clinic} />
        <p className="text-center" role="status">
          {props.text}
        </p>
        {props.onSignOut && (
          <GlassButton variant="ghost" onClick={props.onSignOut}>
            Гарах
          </GlassButton>
        )}
      </div>
    </GlassPage>
  );
}
