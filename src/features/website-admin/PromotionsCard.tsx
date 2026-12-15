import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date, isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { EN_HINT, TextArea } from './fields';

type Promotion = {
  id: string;
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  endsOn: string;
  active: boolean;
  expired: boolean;
};
type Draft = Pick<Promotion, 'title' | 'body' | 'titleEn' | 'bodyEn' | 'endsOn'>;

/** "Урамшуулал": offers on the website's home page. Each hides itself after its end date. */
export function PromotionsCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ promotions: Promotion[] }>('/admin/promotions', token);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft; original: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (id: string | null, draft: Draft) => {
    setError(null);
    setEditing({ id, draft, original: draft });
  };
  const save = async () => {
    if (!editing) return;
    setError(null);
    try {
      const { id, draft, original } = editing;
      // A change sends only what changed: an ended offer can be renamed without a new end date.
      const changed = Object.fromEntries(Object.entries(draft).filter(([k, v]) => original[k as keyof Draft] !== v));
      if (id) await api(`/admin/promotions/${id}`, { token, method: 'PATCH', body: changed });
      else await api('/admin/promotions', { token, method: 'POST', body: draft });
      toast('Хадгаллаа');
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const setActive = async (p: Promotion, active: boolean) => {
    try {
      await api(`/admin/promotions/${p.id}`, { token, method: 'PATCH', body: { active } });
      list.reload();
    } catch (err) {
      toast(errorMessage(err));
    }
  };
  const set = (patch: Partial<Draft>) => editing && setEditing({ ...editing, draft: { ...editing.draft, ...patch } });

  return (
    <Card
      title="Урамшуулал"
      testId="promotions-card"
      actions={
        <Button
          size="sm"
          onClick={() => open(null, { title: '', body: '', titleEn: '', bodyEn: '', endsOn: isoDay() })}
        >
          Урамшуулал нэмэх
        </Button>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data?.promotions.length === 0 && <Empty>Урамшуулал алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {list.data?.promotions.map((p) => (
          <li key={p.id} className="rounded-2xl bg-white/40 p-3 text-sm" data-testid="promotion-row">
            <div className="flex flex-wrap items-center gap-2">
              <b className="flex-1">{p.title}</b>
              <span className={p.expired ? 'note-bad rounded-full px-2 text-xs' : 'muted text-xs'}>
                {p.expired ? `Дууссан · ${date(p.endsOn)}` : `${date(p.endsOn)} хүртэл`}
              </span>
              {!p.expired && <Switch label="Харуулах" checked={p.active} onChange={(v) => void setActive(p, v)} />}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  open(p.id, { title: p.title, body: p.body, titleEn: p.titleEn, bodyEn: p.bodyEn, endsOn: p.endsOn })
                }
              >
                Засах
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {editing && (
        <Dialog title={editing.id ? 'Урамшуулал засах' : 'Урамшуулал нэмэх'} onClose={() => setEditing(null)} wide>
          <div className="flex flex-col gap-3">
            <Field label="Гарчиг">
              <TextInput
                value={editing.draft.title}
                onChange={(v) => set({ title: v })}
                maxLength={120}
                ariaLabel="Урамшууллын гарчиг"
              />
            </Field>
            <TextArea label="Тайлбар" value={editing.draft.body} onChange={(v) => set({ body: v })} maxLength={1000} />
            <Field label="Дуусах өдөр" hint="Энэ өдрийн төгсгөлд вэбсайтаас өөрөө алга болно.">
              <TextInput
                type="date"
                value={editing.draft.endsOn}
                onChange={(v) => set({ endsOn: v })}
                ariaLabel="Дуусах өдөр"
              />
            </Field>
            <Field label="Гарчиг англиар" hint={EN_HINT}>
              <TextInput
                value={editing.draft.titleEn}
                onChange={(v) => set({ titleEn: v })}
                maxLength={120}
                ariaLabel="Гарчиг англиар"
              />
            </Field>
            <TextArea
              label="Тайлбар англиар"
              value={editing.draft.bodyEn}
              onChange={(v) => set({ bodyEn: v })}
              maxLength={1000}
            />
            <ErrorText>{error}</ErrorText>
            <div className="flex gap-2">
              <Button onClick={() => void save()}>Хадгалах</Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Болих
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
