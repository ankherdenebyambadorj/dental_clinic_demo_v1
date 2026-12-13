import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Chip, Dialog, Empty, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import type { Bundle } from './bundleTypes';

type Draft = { id?: string; name: string; price: string; serviceIds: string[] };

/** Several services sold at one price. Switched off, never deleted. */
export function BundlesCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ bundles: Bundle[] }>('/bundles', token);
  const [editing, setEditing] = useState<Draft | null>(null);

  const toggle = async (b: Bundle) => {
    try {
      await api(`/bundles/${b.id}`, { token, method: 'PATCH', body: { active: !b.active } });
      toast(b.active ? 'Багцыг унтраалаа' : 'Багцыг асаалаа');
      list.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const rows = list.data?.bundles ?? [];
  return (
    <Card
      title="Үйлчилгээний багц"
      testId="bundles-card"
      actions={
        <Button size="sm" onClick={() => setEditing({ name: '', price: '', serviceIds: [] })}>
          + Багц
        </Button>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Багц алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows.map((b) => (
          <li
            key={b.id}
            data-testid="bundle-row"
            className={`flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3 ${b.active ? '' : 'opacity-60'}`}
          >
            <span className="flex-1">
              <span className="font-bold">{b.name}</span>
              <span className="muted block text-xs">
                {b.services.map((s) => s.name).join(', ')} · тусдаа {money(b.servicesTotal)}
              </span>
            </span>
            <span className="font-bold tabular-nums">{money(b.price)}</span>
            <Switch label={b.active ? 'Идэвхтэй' : 'Унтраасан'} checked={b.active} onChange={() => void toggle(b)} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setEditing({ id: b.id, name: b.name, price: String(b.price), serviceIds: b.services.map((s) => s.id) })
              }
            >
              Засах
            </Button>
          </li>
        ))}
      </ul>
      {editing && (
        <BundleDialog
          draft={editing}
          onClose={() => setEditing(null)}
          onSaved={() => (setEditing(null), list.reload())}
        />
      )}
    </Card>
  );
}

function BundleDialog(props: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const { token, services } = useStaff();
  const toast = useToast();
  const [d, setD] = useState(props.draft);
  const [error, setError] = useState<string | null>(null);
  const pick = (id: string) =>
    setD({
      ...d,
      serviceIds: d.serviceIds.includes(id) ? d.serviceIds.filter((x) => x !== id) : [...d.serviceIds, id],
    });
  const separate = services.filter((s) => d.serviceIds.includes(s.id)).reduce((sum, s) => sum + s.price, 0);
  const save = async () => {
    setError(null);
    const body = { name: d.name, price: Number(d.price || 0), serviceIds: d.serviceIds };
    try {
      await api(d.id ? `/bundles/${d.id}` : '/bundles', { token, method: d.id ? 'PATCH' : 'POST', body });
      toast('Хадгаллаа');
      props.onSaved();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title={d.id ? 'Багц засах' : 'Шинэ багц'} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Нэр">
          <TextInput value={d.name} onChange={(name) => setD({ ...d, name })} ariaLabel="Багцын нэр" />
        </Field>
        <Field label="Багцын үнэ (₮)" hint={`Тусдаа авбал ${money(separate)}`}>
          <TextInput
            value={d.price}
            onChange={(v) => setD({ ...d, price: v.replace(/\D/g, '').slice(0, 9) })}
            inputMode="numeric"
            ariaLabel="Багцын үнэ"
          />
        </Field>
        <span className="text-sm">Үйлчилгээ (дор хаяж 2)</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Багцын үйлчилгээ">
          {services
            .filter((s) => s.active || d.serviceIds.includes(s.id))
            .map((s) => (
              <Chip key={s.id} active={d.serviceIds.includes(s.id)} onClick={() => pick(s.id)}>
                {s.name}
              </Chip>
            ))}
        </div>
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Dialog>
  );
}
