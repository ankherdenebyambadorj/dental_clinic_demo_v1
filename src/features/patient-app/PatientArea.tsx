import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import { SignInScreen } from '../auth/SignInScreen';
import type { Session } from '../auth/useSession';
import type { Clinic } from '../clinic/useClinic';
import { ClinicHeader, ClinicPhone, GlassButton, GlassPage, SessionErrorCard } from '../shell/Glass';

/** Patient app (/app): sign in, enter a phone number, wait for reception to confirm. */
export function PatientArea({ clinic, session }: { clinic: Clinic; session: Session }) {
  if (session.state === 'loading') return <GlassPage>{null}</GlassPage>;
  if (session.state === 'error') {
    return <SessionErrorCard clinic={clinic} message={session.message} code={session.code} onRetry={session.retry} />;
  }
  if (session.state === 'signed_out') return <SignInScreen clinic={clinic} auth={session.auth} />;

  const signOut = () => void session.auth.signOut();
  const { me } = session;
  if (me.kind === 'staff') {
    return <Card clinic={clinic} text="Ажилтны бүртгэлээр үйлчлүүлэгчийн апп ашиглах боломжгүй." onSignOut={signOut} />;
  }
  if (me.kind === 'patient' && me.status === 'pending') {
    return (
      <Card
        clinic={clinic}
        text="Таны хүсэлтийг ресепшн баталгаажуулахыг хүлээж байна."
        onSignOut={signOut}
        showPhone
      />
    );
  }
  if (me.kind === 'patient' && me.status === 'linked') {
    return (
      <Card
        clinic={clinic}
        text={`Сайн байна уу, ${me.patient?.fullName ?? ''}. Таны бүртгэл баталгаажсан.`}
        onSignOut={signOut}
      />
    );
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

  const input =
    'w-full rounded-2xl border border-white/40 bg-white/20 px-4 py-3 text-white placeholder-white/70 outline-none focus:border-white';
  return (
    <GlassPage>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <ClinicHeader clinic={props.clinic} />
        <p className="text-center text-sm">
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
          <p role="alert" className="text-center text-sm">
            {error}
          </p>
        )}
        <GlassButton type="submit" onClick={() => undefined}>
          Илгээх
        </GlassButton>
        <GlassButton variant="ghost" onClick={props.onSignOut}>
          Гарах
        </GlassButton>
      </form>
    </GlassPage>
  );
}

function Card(props: { clinic: Clinic; text: string; onSignOut?: () => void; showPhone?: boolean }) {
  return (
    <GlassPage>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={props.clinic} />
        <p className="text-center" role="status">
          {props.text}
        </p>
        {props.showPhone && <ClinicPhone clinic={props.clinic} />}
        {props.onSignOut && (
          <GlassButton variant="ghost" onClick={props.onSignOut}>
            Гарах
          </GlassButton>
        )}
      </div>
    </GlassPage>
  );
}
