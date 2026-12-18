import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import type { AuthClient } from '../auth/authClient';
import type { Clinic } from '../clinic/useClinic';
export { useCodeSignIn } from '../auth/useCodeSignIn';
import { ClinicHeader, ClinicPhone, GlassButton, GlassPage } from '../shell/Glass';

/** The code typed before the anonymous session exists; the next screen sends it once. */
const PENDING_KEY = 'app-sign-in-code';

function CodeInput(props: { code: string; onChange: (code: string) => void }) {
  return (
    <input
      className="field min-h-12 text-center text-[24px] tracking-[0.4em]"
      aria-label="Нэвтрэх код"
      placeholder="000000"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={props.code}
      onChange={(e) => props.onChange(e.target.value.replace(/\D/g, ''))}
    />
  );
}

/** On the sign-in screen: the fallback 6-digit code from reception. */
export function CodeSignInForm({ auth }: { auth: AuthClient }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      sessionStorage.setItem(PENDING_KEY, code);
      sessionStorage.removeItem('app-sign-in-phone');
      await auth.signInAnonymously();
    } catch {
      sessionStorage.removeItem(PENDING_KEY);
      setBusy(false);
      setError('Кодоор нэвтэрч чадсангүй. Түр хүлээгээд дахин оролдоно уу.');
    }
  };
  return (
    <form
      className="flex flex-col gap-3 border-t border-white/50 pt-6"
      onSubmit={(e) => void submit(e)}
      data-testid="code-sign-in"
    >
      <p className="muted text-center text-sm">Эсвэл ресепшнээс 6 оронтой код аваад энд оруулна уу.</p>
      <CodeInput code={code} onChange={setCode} />
      {error && (
        <p role="alert" className="note-bad text-center text-sm">
          {error}
        </p>
      )}
      <GlassButton type="submit" disabled={code.length !== 6 || busy} onClick={() => undefined}>
        Кодоор нэвтрэх
      </GlassButton>
    </form>
  );
}

/**
 * A device signed in without Google but not yet linked: sends the code typed on the sign-in
 * screen once, or lets the patient type it again.
 */
export function CodeLinkScreen(props: { clinic: Clinic; token: string; onDone: () => void; onSignOut: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);

  const send = async (value: string) => {
    setError(null);
    setBusy(true);
    try {
      await api('/me/sign-in-code', { token: props.token, body: { code: value } });
      props.onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
      setBusy(false);
    }
  };

  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    if (pending && !sent.current) {
      sent.current = true;
      void send(pending);
    }
    // Once per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <GlassPage>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(code);
        }}
        data-testid="code-link"
      >
        <ClinicHeader clinic={props.clinic} />
        <p className="muted text-center text-sm">Ресепшнээс авсан 6 оронтой кодоо оруулна уу. Код 15 минут хүчинтэй.</p>
        <CodeInput code={code} onChange={setCode} />
        {error && (
          <p role="alert" className="note-bad text-center text-sm">
            {error}
          </p>
        )}
        <GlassButton type="submit" disabled={code.length !== 6 || busy} onClick={() => undefined}>
          Нэвтрэх
        </GlassButton>
        <ClinicPhone clinic={props.clinic} />
        <GlassButton variant="ghost" onClick={props.onSignOut}>
          Буцах
        </GlassButton>
      </form>
    </GlassPage>
  );
}
