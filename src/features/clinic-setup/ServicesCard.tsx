import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import type { Service } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { PriceHistoryDialog } from './PriceHistoryDialog';

type Draft = { name: string; minutes: string; price: string; noteTemplate: string };

/** Services with minutes and price. Admin adds, edits and switches off; others read. */
export function ServicesCard({ readOnly }: { readOnly: boolean }) {
  const { services, reloadLists, token } = useStaff();
  const toast = useToast();
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [history, setHistory] = useState<Service | null>(null);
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
            className={`flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 px-3 py-2 ${s.active ? '' : 'opacity-60'}`}
          >
            <span className="flex-1">
              {s.name} · {s.minutes} мин
            </span>
            <span className="font-bold tabular-nums">{money(s.price)}</span>
            {!readOnly && (
              <>
                <Button size="sm" variant="ghost" onClick={() => setHistory(s)}>
                  Үнийн түүх
                </Button>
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
      {history && <PriceHistoryDialog service={history} onClose={() => setHistory(null)} />}
      {editing && <ServiceDialog service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ServiceDialog({ service, onClose }: { service: Service | null; onClose: () => void }) {
  const { token, reloadLists } = useStaff();
  const toast = useToast();
  const [d, setD] = useState<Draft>({
    name: service?.name ?? '',
    minutes: String(service?.minutes ?? 30),
    price: String(service?.price ?? 0),
    noteTemplate: service?.noteTemplate ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    const fields = { name: d.name, minutes: Number(d.minutes), price: Number(d.price) };
    // The template is set when editing; a new service starts with an empty one.
    const body = service ? { ...fields, noteTemplate: d.noteTemplate } : fields;
    try {
      await api(service ? `/services/${service.id}` : '/services', { token, method: service ? 'PATCH' : 'POST', body });
      toast('Хадгаллаа');
      reloadLists();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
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
        {service && (
          <Field
            label="Тэмдэглэлийн загвар"
            hint="Эмч үзлэгийн тэмдэглэлд нэг товчоор оруулна; эмч бүр өөрийнхөөрөө засаж болно."
          >
            <textarea
              value={d.noteTemplate}
              onChange={(e) => setD({ ...d, noteTemplate: e.target.value })}
              aria-label="Тэмдэглэлийн загвар"
              rows={5}
              maxLength={4000}
              placeholder={'Жишээ: Гомдол:\nШүд:\nХийсэн эмчилгээ:'}
              className="field w-full"
            />
          </Field>
        )}
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Dialog>
  );
}
