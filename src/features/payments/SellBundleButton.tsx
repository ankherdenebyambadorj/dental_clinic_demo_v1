import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { Bundle } from '../clinic-setup/bundleTypes';
import { useToast } from '../shell/toast';
import { Button, Dialog, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';

/** Reception or admin bills a patient for a whole bundle as one invoice. */
export function SellBundleButton({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Багцаар нэхэмжлэх
      </Button>
      {open && <SellBundleDialog patientId={patientId} onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
}

function SellBundleDialog(props: { patientId: string; onClose: () => void; onDone: () => void }) {
  const { token, go } = useStaff();
  const toast = useToast();
  const list = useApi<{ bundles: Bundle[] }>('/bundles', token);
  const [error, setError] = useState<string | null>(null);
  const sell = async (b: Bundle) => {
    setError(null);
    try {
      const res = await api<{ invoice: { id: string } }>('/invoices/bundle', {
        token,
        body: { patientId: props.patientId, bundleId: b.id },
      });
      toast(`${b.name}: нэхэмжлэх үүслээ`);
      props.onDone();
      go('payments', 'unpaid', res.invoice.id);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const rows = (list.data?.bundles ?? []).filter((b) => b.active);
  return (
    <Dialog title="Багцаар нэхэмжлэх" onClose={props.onClose}>
      <ErrorText>{list.error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Идэвхтэй багц алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows.map((b) => (
          <li key={b.id} className="flex items-center gap-3 rounded-2xl bg-white/40 p-3">
            <span className="flex-1">
              <span className="font-bold">{b.name}</span>
              <span className="muted block text-xs">{b.services.map((s) => s.name).join(', ')}</span>
            </span>
            <Button size="sm" onClick={() => void sell(b)}>
              {money(b.price)}
            </Button>
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}
