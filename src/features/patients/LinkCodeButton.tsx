import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { time } from '../../lib/format';
import { useCodeSignIn } from '../auth/useCodeSignIn';
import { useToast } from '../shell/toast';
import { Button, Dialog } from '../shell/ui';
import { useStaff } from '../staff/context';

type Shown = { code: string; expiresAt: string };

/**
 * Reception: a one-time 6-digit sign-in code, the fallback when the patient cannot get the SMS
 * code (SMS off, or an older phone). Shown only when the clinic allows code sign-in.
 */
export function LinkCodeButton({ patientId }: { patientId: string }) {
  const { token } = useStaff();
  const toast = useToast();
  const codeSignIn = useCodeSignIn();
  const [shown, setShown] = useState<Shown | null>(null);

  const create = async () => {
    try {
      setShown(await api<Shown>(`/patients/${patientId}/sign-in-code`, { token, body: {} }));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  if (!codeSignIn) return null;
  return (
    <>
      <Button variant="ghost" onClick={() => void create()}>
        Нэвтрэх код (6 орон)
      </Button>
      {shown && (
        <Dialog title="Нэвтрэх код (6 орон)" onClose={() => setShown(null)}>
          <p className="text-center text-4xl font-extrabold tracking-[0.25em] tabular-nums" data-testid="link-code">
            {shown.code.slice(0, 3)} {shown.code.slice(3)}
          </p>
          <p className="mt-3 text-center text-sm">
            Өвчтөн /app-ын нэвтрэх хуудсанд «Кодоор нэвтрэх» хэсэгт оруулна. {time(shown.expiresAt)} хүртэл, нэг удаа
            ажиллана.
          </p>
        </Dialog>
      )}
    </>
  );
}
