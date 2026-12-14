import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { time } from '../../lib/format';
import { useCodeSignIn } from '../auth/useCodeSignIn';
import { useToast } from '../shell/toast';
import { Button, Dialog } from '../shell/ui';
import { useStaff } from '../staff/context';

type Shown = { kind: 'link' | 'sign_in'; code: string; expiresAt: string };

const TEXT: Record<Shown['kind'], { title: string; how: string }> = {
  link: { title: 'Апп холбох код', how: 'Өвчтөн /app-д Google-ээр нэвтэрээд "Холбох код" хэсэгт оруулна.' },
  sign_in: {
    title: 'Нэвтрэх код (Google-гүй)',
    how: 'Өвчтөн /app-ын нэвтрэх хуудсанд "Кодоор нэвтрэх" хэсэгт оруулна.',
  },
};

/**
 * Reception: a one-time code for a patient who cannot use the usual link request (often an
 * older person). 8 digits with Google; 6 digits without Google when the clinic allows it.
 */
export function LinkCodeButton({ patientId }: { patientId: string }) {
  const { token } = useStaff();
  const toast = useToast();
  const codeSignIn = useCodeSignIn();
  const [shown, setShown] = useState<Shown | null>(null);

  const create = async (kind: Shown['kind']) => {
    const path = kind === 'link' ? 'link-code' : 'sign-in-code';
    try {
      const r = await api<{ code: string; expiresAt: string }>(`/patients/${patientId}/${path}`, { token, body: {} });
      setShown({ kind, ...r });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const half = shown ? Math.ceil(shown.code.length / 2) : 0;
  return (
    <>
      <Button variant="ghost" onClick={() => void create('link')}>
        Апп холбох код
      </Button>
      {codeSignIn && (
        <Button variant="ghost" onClick={() => void create('sign_in')}>
          Нэвтрэх код (Google-гүй)
        </Button>
      )}
      {shown && (
        <Dialog title={TEXT[shown.kind].title} onClose={() => setShown(null)}>
          <p className="text-center text-4xl font-extrabold tracking-[0.25em] tabular-nums" data-testid="link-code">
            {shown.code.slice(0, half)} {shown.code.slice(half)}
          </p>
          <p className="mt-3 text-center text-sm">
            {TEXT[shown.kind].how} {time(shown.expiresAt)} хүртэл, нэг удаа ажиллана.
          </p>
        </Dialog>
      )}
    </>
  );
}
