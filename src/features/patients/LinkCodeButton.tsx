import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { time } from '../../lib/format';
import { useToast } from '../shell/toast';
import { Button, Dialog } from '../shell/ui';
import { useStaff } from '../staff/context';

/**
 * Reception: a one-time 8-digit code for a patient who cannot use the usual link request
 * (often an older person). It works once and expires; a new code ends the old one.
 */
export function LinkCodeButton({ patientId }: { patientId: string }) {
  const { token } = useStaff();
  const toast = useToast();
  const [shown, setShown] = useState<{ code: string; expiresAt: string } | null>(null);

  const create = async () => {
    try {
      setShown(await api<{ code: string; expiresAt: string }>(`/patients/${patientId}/link-code`, { token, body: {} }));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <>
      <Button variant="ghost" onClick={() => void create()}>
        Апп холбох код
      </Button>
      {shown && (
        <Dialog title="Апп холбох код" onClose={() => setShown(null)}>
          <p
            className="text-center text-4xl font-extrabold tracking-[0.25em] tabular-nums"
            data-testid="link-code"
          >
            {shown.code.slice(0, 4)} {shown.code.slice(4)}
          </p>
          <p className="mt-3 text-center text-sm">
            Өвчтөн /app-д нэвтэрээд "Холбох код" хэсэгт оруулна. {time(shown.expiresAt)} хүртэл, нэг удаа ажиллана.
          </p>
        </Dialog>
      )}
    </>
  );
}
