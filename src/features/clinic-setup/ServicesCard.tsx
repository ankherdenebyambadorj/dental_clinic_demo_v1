import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { Material, Service } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, Select, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Draft = { name: string; minutes: string; price: string; materials: { materialId: string; qty: string }[] };

/** Services with minutes, price and materials. Admin adds, edits and switches off; others read. */
export function ServicesCard({ readOnly }: { readOnly: boolean }) {
  const { services, reloadLists, token } = useStaff();
  const toast = useToast();
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const toggle = async (s: Service) => {
    try {
      await api(`/services/${s.id}`, { token, method: 'PATCH', body: { active: !s.active } });
      toast(s.active ? 'Үйлчилгээг унтраалаа' : 'Үйлчилгээг асаалаа');
      reloadLists();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <Card
      title="Үйлчилгээ, үнэ"
      testId="services-card"
      actions={
        !readOnly && (
          <Button size="sm" onClick={() => setEditing('new')}>
            + Үйлчилгээ
          </Button>
        )
      }
    >
      <ul className="flex flex-col gap-2">
        {services.map((s) => (
          <li
            key={s.id}
            className={`flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 ${s.active ? '' : 'opacity-60'}`}
          >
            <span className="flex-1">
              {s.name} · {s.minutes} мин
            </span>
            <span className="font-medium tabular-nums">{money(s.price)}</span>
            {!readOnly && (
              <>
                <Switch
                  label={s.active ? 'Идэвхтэй' : 'Унтраасан'}
                  checked={s.active}
                  onChange={() => void toggle(s)}
                />
                <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                  Засах
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      {editing && <ServiceDialog service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ServiceDialog({ service, onClose }: { service: Service | null; onClose: () => void }) {
  const { token, reloadLists } = useStaff();
  const toast = useToast();
  const materials = useApi<{ materials: Material[] }>('/materials', token);
  const [d, setD] = useState<Draft>({
    name: service?.name ?? '',
    minutes: String(service?.minutes ?? 30),
    price: String(service?.price ?? 0),
    materials: (service?.materials ?? []).map((m) => ({ materialId: m.materialId, qty: String(m.qty) })),
  });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    const body = {
      name: d.name,
      minutes: Number(d.minutes),
      price: Number(d.price),
      materials: d.materials.filter((m) => m.materialId).map((m) => ({ materialId: m.materialId, qty: Number(m.qty) })),
    };
    try {
      await api(service ? `/services/${service.id}` : '/services', { token, method: service ? 'PATCH' : 'POST', body });
      toast('Хадгаллаа');
      reloadLists();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const options = [
    { value: '', label: 'Материал сонгох' },
    ...(materials.data?.materials ?? []).map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` })),
  ];
  return (
    <Dialog title={service ? 'Үйлчилгээ засах' : 'Шинэ үйлчилгээ'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Нэр">
          <TextInput value={d.name} onChange={(name) => setD({ ...d, name })} ariaLabel="Үйлчилгээний нэр" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Минут">
            <TextInput
              value={d.minutes}
              onChange={(minutes) => setD({ ...d, minutes: minutes.replace(/\D/g, '') })}
              inputMode="numeric"
              ariaLabel="Минут"
            />
          </Field>
          <Field label="Үнэ (₮)">
            <TextInput
              value={d.price}
              onChange={(price) => setD({ ...d, price: price.replace(/\D/g, '') })}
              inputMode="numeric"
              ariaLabel="Үнэ"
            />
          </Field>
        </div>
        <span className="text-sm">Ашиглах материал</span>
        {d.materials.map((m, i) => (
          <div key={i} className="flex gap-2">
            <Select
              ariaLabel="Материал"
              value={m.materialId}
              options={options}
              onChange={(materialId) =>
                setD({ ...d, materials: d.materials.map((x, j) => (j === i ? { ...x, materialId } : x)) })
              }
            />
            <div className="w-24">
              <TextInput
                value={m.qty}
                onChange={(qty) => setD({ ...d, materials: d.materials.map((x, j) => (j === i ? { ...x, qty } : x)) })}
                inputMode="numeric"
                ariaLabel="Тоо"
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setD({ ...d, materials: d.materials.filter((_, j) => j !== i) })}
            >
              Хасах
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setD({ ...d, materials: [...d.materials, { materialId: '', qty: '1' }] })}
        >
          + Материал
        </Button>
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Dialog>
  );
}
