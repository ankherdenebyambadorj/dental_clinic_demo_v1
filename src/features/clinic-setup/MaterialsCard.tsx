import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import type { Material } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Draft = { id?: string; name: string; unit: string; minQty: string; receipt: string };
const num = (v: string) => v.replace(/[^\d.]/g, '').slice(0, 8);

/** Stock items: name, unit, minimum quantity, receipts. Switched off, never deleted. */
export function MaterialsCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ materials: Material[] }>('/materials', token);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (m: Material) => {
    try {
      await api(`/materials/${m.id}`, { token, method: 'PATCH', body: { active: !m.active } });
      toast(m.active ? 'Барааг унтраалаа' : 'Барааг асаалаа');
      list.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const save = async () => {
    if (!editing) return;
    setError(null);
    const body = { name: editing.name, unit: editing.unit, minQty: Number(editing.minQty || 0) };
    try {
      if (editing.id) {
        await api(`/materials/${editing.id}`, { token, method: 'PATCH', body });
        if (Number(editing.receipt) > 0) {
          await api(`/materials/${editing.id}/receipts`, { token, body: { qty: Number(editing.receipt) } });
        }
      } else {
        await api('/materials', { token, body });
      }
      toast('Хадгаллаа');
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card
      title="Бараа материал"
      testId="materials-card"
      actions={
        <Button
          size="sm"
          onClick={() => (setError(null), setEditing({ name: '', unit: 'ш', minQty: '0', receipt: '' }))}
        >
          + Бараа
        </Button>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      <ul className="flex flex-col gap-2">
        {list.data?.materials.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3">
            <span className="flex-1">
              {m.name} · {m.qty} {m.unit} (доод {m.minQty})
              {m.lowStock && m.active && (
                <span className="ml-2 rounded-full bg-amber-500/80 px-2 text-xs">Дуусч байна</span>
              )}
            </span>
            <Switch label="Идэвхтэй" checked={m.active} onChange={() => void toggle(m)} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => (
                setError(null),
                setEditing({ id: m.id, name: m.name, unit: m.unit, minQty: String(m.minQty), receipt: '' })
              )}
            >
              Засах
            </Button>
          </li>
        ))}
      </ul>
      {editing && (
        <Dialog title={editing.id ? editing.name : 'Шинэ бараа'} onClose={() => setEditing(null)}>
          <div className="flex flex-col gap-3">
            <Field label="Нэр">
              <TextInput
                value={editing.name}
                onChange={(name) => setEditing({ ...editing, name })}
                ariaLabel="Барааны нэр"
              />
            </Field>
            <Field label="Хэмжих нэгж">
              <TextInput
                value={editing.unit}
                onChange={(unit) => setEditing({ ...editing, unit })}
                ariaLabel="Хэмжих нэгж"
              />
            </Field>
            <Field label="Доод хэмжээ">
              <TextInput
                value={editing.minQty}
                onChange={(v) => setEditing({ ...editing, minQty: num(v) })}
                inputMode="numeric"
                ariaLabel="Доод хэмжээ"
              />
            </Field>
            {editing.id && (
              <Field label="Орлого (заавал биш)" hint="Ирсэн тоо хэмжээг нэмнэ">
                <TextInput
                  value={editing.receipt}
                  onChange={(v) => setEditing({ ...editing, receipt: num(v) })}
                  inputMode="numeric"
                  ariaLabel="Орлого"
                />
              </Field>
            )}
            <ErrorText>{error}</ErrorText>
            <Button onClick={() => void save()}>Хадгалах</Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
