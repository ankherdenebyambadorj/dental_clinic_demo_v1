import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { PatientSignInOptions } from '../auth/useCodeSignIn';
import type { Clinic } from '../clinic/useClinic';
import { AuthButton, AuthPage, AuthPhone } from './AuthPage';
import { CodeSignInForm } from './CodeSignIn';

/** The phone typed before the anonymous session exists; kept until the code is accepted. */
export const PENDING_PHONE_KEY = 'app-sign-in-phone';

export const SMS_OFF_TEXT =
  'Эмнэлэг SMS үйлчилгээгээ асаагаагүй тул утсаар нэвтрэх боломжгүй байна. Эмнэлэг SMS-ээ асаасны дараа утасны дугаараараа нэвтэрнэ.';

export const pendingPhone = (): string | null => sessionStorage.getItem(PENDING_PHONE_KEY);

/** /app signed out: the registered phone gets an SMS code; reception's 6-digit code is the fallback. */
export function PatientSignIn(props: { clinic: Clinic; auth: AuthClient; options: PatientSignInOptions }) {
  const { clinic, auth, options } = props;
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      sessionStorage.setItem(PENDING_PHONE_KEY, phone);
      await auth.signInAnonymously();
    } catch {
      sessionStorage.removeItem(PENDING_PHONE_KEY);
      setBusy(false);
      setError('Код илгээж чадсангүй. Түр хүлээгээд дахин оролдоно уу.');
    }
  };
  return (
    <AuthPage clinic={clinic}>
      <div className="flex flex-col gap-6">
        {options.phoneSignIn ? (
          <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)} data-testid="phone-sign-in">
            <p className="s-small s-mu" style={{ textAlign: 'center' }}>
              Эмнэлэгт бүртгүүлсэн утасны дугаараа оруулна уу. SMS-ээр нэг удаагийн код ирнэ.
            </p>
            <input
              className="s-field s-code-field"
              aria-label="Утасны дугаар"
              placeholder="99112233"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={8}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
            />
            {error && (
              <p role="alert" className="s-alert">
                {error}
              </p>
            )}
            <AuthButton type="submit" disabled={phone.length !== 8 || busy} onClick={() => undefined}>
              Код авах
            </AuthButton>
          </form>
        ) : (
          <p className="s-alert" role="status" data-testid="sms-off-note">
            {SMS_OFF_TEXT}
          </p>
        )}
        {options.codeSignIn ? <CodeSignInForm auth={auth} /> : !options.phoneSignIn && <AuthPhone clinic={clinic} />}
      </div>
    </AuthPage>
  );
}

/**
 * Signed in without Google, not linked yet, with a phone typed on the sign-in screen: asks for
 * the SMS code once, then takes the 6 digits.
 */
export function PhoneCodeScreen(props: {
  clinic: Clinic;
  token: string;
  phone: string;
  onDone: () => void;
  onSignOut: () => void;
}) {
  const { phone } = props;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  const ask = async () => {
    setError(null);
    try {
      const r = await api<{ message: string }>('/me/phone-code', { token: props.token, body: { phone } });
      setNote(r.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    }
  };

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
    // Once per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/me/phone-code/verify', { token: props.token, body: { phone, code } });
      sessionStorage.removeItem(PENDING_PHONE_KEY);
      props.onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
      setBusy(false);
    }
  };

  const back = () => {
    sessionStorage.removeItem(PENDING_PHONE_KEY);
    props.onSignOut();
  };

  return (
    <AuthPage clinic={props.clinic}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void verify(e)} data-testid="phone-code">
        <p className="s-b" style={{ textAlign: 'center' }}>
          {phone}
        </p>
        {note && (
          <p className="s-small s-mu" style={{ textAlign: 'center' }} role="status">
            {note}
          </p>
        )}
        <input
          className="s-field s-code-field"
          aria-label="SMS код"
          placeholder="000000"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
        {error && (
          <p role="alert" className="s-alert">
            {error}
          </p>
        )}
        <AuthButton type="submit" disabled={code.length !== 6 || busy} onClick={() => undefined}>
          Нэвтрэх
        </AuthButton>
        <AuthButton variant="ghost" onClick={() => void ask()}>
          Код дахин авах
        </AuthButton>
        <AuthPhone clinic={props.clinic} />
        <AuthButton variant="ghost" onClick={back}>
          Буцах
        </AuthButton>
      </form>
    </AuthPage>
  );
}
