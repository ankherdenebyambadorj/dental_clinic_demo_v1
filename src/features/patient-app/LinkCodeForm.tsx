import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../../lib/api';
import { GlassButton } from '../shell/Glass';

/** "Ресепшнээс код авсан уу?": an 8-digit one-time code links the account at once. */
export function LinkCodeForm({ token, onDone }: { token: string; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/me/link-code', { token, body: { code } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    }
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit} data-testid="link-code-form">
      <p className="muted text-center text-sm">Ресепшнээс 8 оронтой код авсан бол энд оруулна уу.</p>
      <input
        className="field min-h-12 text-center text-[20px] tracking-[0.3em]"
        aria-label="Холбох код"
        placeholder="00000000"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={8}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
      />
      {error && (
        <p role="alert" className="note-bad text-center text-sm">
          {error}
        </p>
      )}
      <GlassButton type="submit" variant="ghost" disabled={code.length !== 8} onClick={() => undefined}>
        Кодоор холбох
      </GlassButton>
    </form>
  );
}
