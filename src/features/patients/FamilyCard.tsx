import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { PatientListItem } from '../../lib/types';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Person = { linkId: string; id: string; fullName: string; birthDate: string | null };
type Family = { children: Person[]; parents: Person[] };

/**
 * "Гэр бүл" (reception and admin): link a child to this patient so the parent sees the
 * child's records in the patient app. Ending a link needs a reason; history stays.
 */
export function FamilyCard({ patientId }: { patientId: string }) {
  const { token } = useStaff();
  const toast = useToast();
  const family = useApi<Family>(`/patients/${patientId}/family`, token);
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState<{ linkId: string; reason: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const end = async () => {
    if (!ending) return;
    setError(null);
    try {
      await api(`/family-links/${ending.linkId}/end`, { token, body: { reason: ending.reason } });
      toast('Холбоосыг цуцаллаа');
      setEnding(null);
      family.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const row = (p: Person, role: string) => (
    <li key={p.linkId} className="flex flex-col gap-2 rounded-2xl bg-white/40 p-3 text-sm" data-testid="family-row">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1">
          <b>{p.fullName}</b> · {role}
        </span>
        {ending?.linkId !== p.linkId && (
          <Button size="sm" variant="ghost" onClick={() => setEnding({ linkId: p.linkId, reason: '' })}>
            Цуцлах
          </Button>
        )}
      </div>
      {ending?.linkId === p.linkId && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1">
            <TextInput
              value={ending.reason}
              onChange={(reason) => setEnding({ ...ending, reason })}
              placeholder="Шалтгаан: жишээ нь буруу холбосон"
              ariaLabel="Цуцлах шалтгаан"
              maxLength={300}
            />
          </div>
          <Button size="sm" variant="danger" onClick={() => void end()}>
            Цуцлах
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEnding(null)}>
            Болих
          </Button>
        </div>
      )}
    </li>
  );

  const data = family.data;
  return (
    <Card
      title="Гэр бүл"
      testId="family-card"
      actions={
        <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
          Хүүхэд холбох
        </Button>
      }
    >
      <ErrorText>{family.error ?? error}</ErrorText>
      {data && data.children.length + data.parents.length === 0 && (
        <p className="muted text-sm">
          Холбосон хүүхэд алга. Холбовол эцэг эх нь аппаасаа хүүхдийнхээ цаг, эмчилгээ, файлыг харна.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {data?.children.map((c) => row(c, 'хүүхэд'))}
        {data?.parents.map((p) => row(p, 'эцэг эх (энэ хүүхдийн мэдээллийг харна)'))}
      </ul>
      {adding && (
        <AddChildDialog
          patientId={patientId}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            family.reload();
          }}
        />
      )}
    </Card>
  );
}

function AddChildDialog(props: { patientId: string; onClose: () => void; onDone: () => void }) {
  const { token } = useStaff();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const query = q.trim();
  const found = useApi<{ patients: PatientListItem[] }>(
    query.length >= 2 ? `/patients?q=${encodeURIComponent(query)}` : null,
    token,
  );
  const link = async (childId: string) => {
    setError(null);
    try {
      await api(`/patients/${props.patientId}/family`, { token, body: { childId } });
      toast('Хүүхдийг холболоо');
      props.onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const options = (found.data?.patients ?? []).filter((p) => p.id !== props.patientId);
  return (
    <Dialog title="Хүүхэд холбох" onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <p className="muted text-sm">Хүүхдийн карт өмнө нь нээгдсэн байх ёстой. Нэр эсвэл утсаар хайна уу.</p>
        <TextInput value={q} onChange={setQ} placeholder="Нэр эсвэл утас" ariaLabel="Хүүхэд хайх" />
        <ErrorText>{error ?? found.error}</ErrorText>
        <ul className="flex flex-col gap-2" data-testid="child-options">
          {options.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-white/40 p-3 text-sm">
              <span className="flex-1">
                {p.fullName} · {p.phone}
              </span>
              <Button size="sm" onClick={() => void link(p.id)}>
                Холбох
              </Button>
            </li>
          ))}
        </ul>
        {query.length >= 2 && found.data && options.length === 0 && <p className="muted text-sm">Олдсонгүй.</p>}
      </div>
    </Dialog>
  );
}
