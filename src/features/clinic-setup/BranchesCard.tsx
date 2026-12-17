import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { Branch, WeekHours } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { BranchClockFields, clockBody, clockDraftOf, type ClockDraft } from './BranchClockFields';
import { WEEKDAYS, WeekHoursEditor } from './WeekHoursEditor';

type Draft = { id?: string; name: string; address: string; phone: string; openingHours: WeekHours; clock: ClockDraft };
const BLANK: Draft = {
  name: '',
  address: '',
  phone: '',
  openingHours: {
    mon: ['09:00', '18:00'],
    tue: ['09:00', '18:00'],
    wed: ['09:00', '18:00'],
    thu: ['09:00', '18:00'],
    fri: ['09:00', '18:00'],
  },
  clock: clockDraftOf(),
};

const hoursText = (h: WeekHours) =>
  WEEKDAYS.filter(([d]) => h[d])
    .map(([d, label]) => `${label.slice(0, 2)} ${h[d]?.join('–')}`)
    .join(', ') || 'Цаг тохируулаагүй';

/** Branches: name, address, optional phone (clinic phone when empty) and opening hours. */
export function BranchesCard() {
  const { token, branches, clinic, reloadLists, reloadClinic } = useStaff();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const changed = () => (reloadLists(), reloadClinic());
  const toggle = async (b: Branch) => {
    try {
      await api(`/branches/${b.id}`, { token, method: 'PATCH', body: { active: !b.active } });
      toast(b.active ? 'Салбарыг унтраалаа' : 'Салбарыг асаалаа');
      changed();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <Card
      title="Салбар"
      testId="branches-card"
      actions={
        <Button size="sm" onClick={() => setEditing(BLANK)}>
          + Салбар
        </Button>
      }
    >
      <ul className="flex flex-col gap-2">
        {branches.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3">
            <span className="flex-1">
              <b>{b.name}</b> · {b.phone ?? `${clinic.phone ?? ''} (эмнэлгийн)`}
              <br />
              <span className="text-xs text-ink-2">{hoursText(b.openingHours)}</span>
              <br />
              <span className="text-xs text-ink-2">
                {b.clockLatitude === null ? 'Ирцийн байршил тохируулаагүй' : `Ирц: ${b.clockRadiusM} м радиус`}
              </span>
            </span>
            <Switch label="Идэвхтэй" checked={b.active} onChange={() => void toggle(b)} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setEditing({
                  id: b.id,
                  name: b.name,
                  address: b.address,
                  phone: b.phone ?? '',
                  openingHours: b.openingHours,
                  clock: clockDraftOf(b),
                })
              }
            >
              Засах
            </Button>
          </li>
        ))}
      </ul>
      {editing && <BranchDialog draft={editing} onClose={() => setEditing(null)} onSaved={changed} />}
    </Card>
  );
}

function BranchDialog(props: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const { token } = useStaff();
  const toast = useToast();
  const [d, setD] = useState(props.draft);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const body = {
      name: d.name,
      address: d.address,
      phone: d.phone || null,
      openingHours: d.openingHours,
      ...clockBody(d.clock),
    };
    try {
      if (d.id) await api(`/branches/${d.id}`, { token, method: 'PATCH', body });
      else await api('/branches', { token, body });
      toast('Хадгаллаа');
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title={d.id ? d.name : 'Шинэ салбар'} onClose={props.onClose} wide>
      <div className="flex flex-col gap-3">
        <Field label="Нэр">
          <TextInput value={d.name} onChange={(name) => setD({ ...d, name })} ariaLabel="Салбарын нэр" />
        </Field>
        <Field label="Хаяг">
          <TextInput value={d.address} onChange={(address) => setD({ ...d, address })} ariaLabel="Салбарын хаяг" />
        </Field>
        <Field label="Утас (заавал биш)" hint="Хоосон бол эмнэлгийн утас харагдана">
          <TextInput
            value={d.phone}
            onChange={(v) => setD({ ...d, phone: v.replace(/\D/g, '') })}
            maxLength={8}
            inputMode="numeric"
            ariaLabel="Салбарын утас"
          />
        </Field>
        <WeekHoursEditor value={d.openingHours} onChange={(openingHours) => setD({ ...d, openingHours })} />
        <BranchClockFields value={d.clock} onChange={(clock) => setD({ ...d, clock })} />
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Dialog>
  );
}
