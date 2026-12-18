import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { Room } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, Select, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

/** Rooms per branch: add, rename, assign a doctor, switch off. Нүүр room tabs come from this list. */
export function RoomsCard() {
  const { token, rooms, branches, staff, reloadLists } = useStaff();
  const toast = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; branchId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toggle = async (r: Room) => {
    try {
      await api(`/rooms/${r.id}`, { token, method: 'PATCH', body: { active: !r.active } });
      toast(r.active ? 'Өрөөг унтраалаа' : 'Өрөөг асаалаа');
      reloadLists();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const assign = async (r: Room, doctorId: string) => {
    try {
      await api(`/rooms/${r.id}`, { token, method: 'PATCH', body: { doctorId: doctorId || null } });
      toast(doctorId ? 'Өрөөнд эмч оноолоо' : 'Өрөөний эмчийг арилгалаа');
      reloadLists();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  // Doctors of the room's branch (or of no branch) name the room on Нүүр («Болд эмчийн өрөө»).
  const doctorsFor = (branchId: string) =>
    staff.filter((s) => s.role === 'doctor' && (!s.branchId || s.branchId === branchId));
  const save = async () => {
    if (!editing) return;
    try {
      if (editing.id) await api(`/rooms/${editing.id}`, { token, method: 'PATCH', body: { name: editing.name } });
      else await api('/rooms', { token, body: { name: editing.name, branchId: editing.branchId } });
      toast('Хадгаллаа');
      setEditing(null);
      reloadLists();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card
      title="Өрөө"
      testId="rooms-card"
      actions={
        <Button
          size="sm"
          disabled={branches.length === 0}
          onClick={() => (setError(null), setEditing({ name: '', branchId: branches[0]?.id ?? '' }))}
        >
          + Өрөө
        </Button>
      }
    >
      {branches.map((b) => (
        <div key={b.id} className="mb-3">
          <h3 className="mb-2 text-sm font-extrabold">{b.name}</h3>
          <ul className="flex flex-col gap-2">
            {rooms
              .filter((r) => r.branchId === b.id)
              .map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3">
                  <span className="flex-1">{r.name}</span>
                  <span className="w-52">
                    <Select
                      value={r.doctorId ?? ''}
                      onChange={(doctorId) => void assign(r, doctorId)}
                      options={[
                        { value: '', label: 'Эмч оноогоогүй' },
                        ...doctorsFor(r.branchId).map((d) => ({ value: d.id, label: d.fullName })),
                      ]}
                      ariaLabel={`${r.name} өрөөний эмч`}
                    />
                  </span>
                  <Switch label="Идэвхтэй" checked={r.active} onChange={() => void toggle(r)} />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => (setError(null), setEditing({ id: r.id, name: r.name, branchId: r.branchId }))}
                  >
                    Нэр солих
                  </Button>
                </li>
              ))}
          </ul>
        </div>
      ))}
      {editing && (
        <Dialog title={editing.id ? 'Өрөөний нэр' : 'Шинэ өрөө'} onClose={() => setEditing(null)}>
          <div className="flex flex-col gap-3">
            {!editing.id && (
              <Field label="Салбар">
                <Select
                  value={editing.branchId}
                  onChange={(branchId) => setEditing({ ...editing, branchId })}
                  options={branches.map((b) => ({ value: b.id, label: b.name }))}
                  ariaLabel="Салбар"
                />
              </Field>
            )}
            <Field label="Нэр">
              <TextInput
                value={editing.name}
                onChange={(name) => setEditing({ ...editing, name })}
                ariaLabel="Өрөөний нэр"
              />
            </Field>
            <ErrorText>{error}</ErrorText>
            <Button onClick={() => void save()}>Хадгалах</Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
