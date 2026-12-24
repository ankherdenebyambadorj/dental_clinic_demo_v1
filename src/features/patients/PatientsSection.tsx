import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { PatientListItem } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { onPatientSearch, takePatientSearch } from '../staff/patientSearch';
import { DuplicateWarning, useDuplicateCheck } from './duplicates';
import { LinkRequests } from './LinkRequests';
import { PatientRecord } from './PatientRecord';

/** Search with filters Бүгд / Өнөөдөр / Үлдэгдэлтэй; a patient id in the route opens the record. */
export function PatientsSection({ tab, detail }: { tab: string; detail: string }) {
  const { token, me, go } = useStaff();
  const [q, setQ] = useState(takePatientSearch);
  const [debounced, setDebounced] = useState(q);
  useEffect(() => onPatientSearch(setQ), []);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const list = useApi<{ patients: PatientListItem[] }>(
    detail ? null : `/patients?filter=${tab}${debounced ? `&q=${encodeURIComponent(debounced)}` : ''}`,
    token,
  );

  if (detail) return <PatientRecord id={detail} onBack={() => go('patients', tab)} />;
  return (
    <>
      {me.role !== 'doctor' && <LinkRequests />}
      <Card
        title="Өвчтөнүүд"
        testId="patient-list"
        actions={
          me.role !== 'doctor' && (
            <Button size="sm" onClick={() => setAdding(true)}>
              + Өвчтөн нэмэх
            </Button>
          )
        }
      >
        <TextInput value={q} onChange={setQ} placeholder="Нэр эсвэл утсаар хайх" ariaLabel="Өвчтөн хайх" />
        <ErrorText>{list.error}</ErrorText>
        {list.data?.patients.length === 0 && <Empty>Өвчтөн олдсонгүй.</Empty>}
        <ul className="mt-3 flex flex-col gap-2">
          {list.data?.patients.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                data-testid="patient-row"
                onClick={() => go('patients', tab, p.id)}
                className="flex w-full flex-wrap items-center gap-3 rounded-2xl bg-tint p-3 text-left hover:bg-tint-2"
              >
                <span className="flex-1 font-bold">
                  {p.fullName} {p.allergy && <span title={`Харшил: ${p.allergy}`}>⚠️</span>}
                </span>
                <span className="text-sm">{p.phone}</span>
                {p.balance > 0 && <span className="pill pill-bad">Үлдэгдэл {money(p.balance)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {adding && (
        <NewPatientDialog
          onClose={() => setAdding(false)}
          onDone={(id) => {
            setAdding(false);
            go('patients', tab, id);
          }}
        />
      )}
    </>
  );
}

function NewPatientDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const { token } = useStaff();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [allergy, setAllergy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const dup = useDuplicateCheck(token);
  const save = async (confirmDuplicate = false) => {
    setError(null);
    if (!/^[0-9]{8}$/.test(phone)) return setError('Утасны дугаар 8 оронтой тоо байна.');
    try {
      if (!confirmDuplicate && (await dup.check(name, phone))) return;
      const res = await api<{ patient: { id: string } }>('/patients', {
        token,
        body: { fullName: name, phone, birthDate: birthDate || null, allergy, confirmDuplicate },
      });
      toast('Өвчтөн нэмлээ');
      onDone(res.patient.id);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title="Шинэ өвчтөн" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Овог нэр">
          <TextInput value={name} onChange={(v) => (setName(v), dup.clear())} ariaLabel="Овог нэр" />
        </Field>
        <Field label="Утас (8 орон)">
          <TextInput
            value={phone}
            onChange={(v) => (setPhone(v.replace(/\D/g, '')), dup.clear())}
            inputMode="numeric"
            maxLength={8}
            ariaLabel="Утас"
          />
        </Field>
        <Field label="Төрсөн огноо (заавал биш)">
          <TextInput value={birthDate} onChange={setBirthDate} type="date" ariaLabel="Төрсөн огноо" />
        </Field>
        <Field label="Харшил (заавал биш)">
          <TextInput value={allergy} onChange={setAllergy} ariaLabel="Харшил" />
        </Field>
        <ErrorText>{error}</ErrorText>
        {dup.similar.length > 0 ? (
          <DuplicateWarning similar={dup.similar} onPick={(p) => onDone(p.id)} onSaveNew={() => void save(true)} />
        ) : (
          <Button disabled={!name.trim() || phone.length !== 8} onClick={() => void save()}>
            Хадгалах
          </Button>
        )}
      </div>
    </Dialog>
  );
}
