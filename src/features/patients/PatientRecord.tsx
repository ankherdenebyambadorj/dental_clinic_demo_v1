import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date, dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import { STATUS_LABELS, type AppointmentStatus } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText, Field, Switch, Tabs, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { SellBundleButton } from '../payments/SellBundleButton';
import { FamilyCard } from './FamilyCard';
import { FilesTab } from './FilesTab';
import { PatientNotes } from '../team-desk/PatientNotes';
import { useStaffClient } from '../team-desk/staffClient';
import { LinkCodeButton } from './LinkCodeButton';
import { LinkRequests } from './LinkRequests';
import { SummaryCard } from './SummaryCard';

type Patient = {
  id: string;
  fullName: string;
  phone: string;
  birthDate: string | null;
  allergy: string;
  smsOptOut?: boolean;
};
type History = {
  appointments: {
    id: string;
    startsAt: string;
    status: AppointmentStatus;
    serviceName: string;
    doctorName: string;
    roomName: string;
    cancelReason: string | null;
    visitNote: string | null;
    visitId: string | null;
  }[];
  invoices: { id: string; createdAt: string; total: number; paid: number; balance: number; voidedAt: string | null }[];
};

/** Patient record: details, allergy, Google link requests, history and files. */
export function PatientRecord({ id, onBack }: { id: string; onBack: () => void }) {
  const { token, me, go } = useStaff();
  const toast = useToast();
  const data = useApi<{ patient: Patient }>(`/patients/${id}`, token);
  const history = useApi<History>(`/patients/${id}/history`, token);
  const [tab, setTab] = useState<'history' | 'files' | 'notes'>('history');
  const client = useStaffClient();
  const [error, setError] = useState<string | null>(null);
  const p = data.data?.patient;
  const [draft, setDraft] = useDraft(p, (x) => x);

  const save = async () => {
    if (!draft || !p) return;
    setError(null);
    const body =
      me.role === 'doctor'
        ? { allergy: draft.allergy }
        : { fullName: draft.fullName, phone: draft.phone, birthDate: draft.birthDate || null, allergy: draft.allergy };
    try {
      await api(`/patients/${id}`, { token, method: 'PATCH', body });
      toast('Хадгаллаа');
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const setSms = async (enabled: boolean) => {
    setError(null);
    try {
      await api(`/patients/${id}/sms`, { token, method: 'PATCH', body: { enabled } });
      toast(enabled ? 'SMS сануулга асаалаа' : 'SMS сануулга унтраалаа');
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (!p || !draft) return <p>Ачаалж байна…</p>;
  const balance = (history.data?.invoices ?? []).filter((i) => !i.voidedAt).reduce((s, i) => s + i.balance, 0);
  return (
    <>
      <div>
        <Button size="sm" variant="ghost" onClick={onBack}>
          ‹ Жагсаалт
        </Button>
      </div>
      <Card
        title={p.fullName}
        testId="patient-record"
        actions={
          balance > 0 && <span className="pill pill-bad min-h-8 px-3 text-[12.5px]">Үлдэгдэл {money(balance)}</span>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {me.role !== 'doctor' ? (
            <>
              <Field label="Овог нэр">
                <TextInput
                  value={draft.fullName}
                  onChange={(fullName) => setDraft({ ...draft, fullName })}
                  ariaLabel="Овог нэр"
                />
              </Field>
              <Field label="Утас">
                <TextInput
                  value={draft.phone}
                  onChange={(phone) => setDraft({ ...draft, phone: phone.replace(/\D/g, '') })}
                  maxLength={8}
                  inputMode="numeric"
                  ariaLabel="Утас"
                />
              </Field>
              <Field label="Төрсөн огноо">
                <TextInput
                  value={draft.birthDate ?? ''}
                  type="date"
                  onChange={(birthDate) => setDraft({ ...draft, birthDate })}
                  ariaLabel="Төрсөн огноо"
                />
              </Field>
            </>
          ) : (
            <p className="text-sm">
              {p.phone}
              {p.birthDate ? ` · ${date(p.birthDate)}` : ''}
            </p>
          )}
          <Field label="Харшил">
            <TextInput
              value={draft.allergy}
              onChange={(allergy) => setDraft({ ...draft, allergy })}
              placeholder="Жишээ: Пенициллин"
              ariaLabel="Харшил"
            />
          </Field>
        </div>
        {me.role !== 'doctor' && (
          <div className="mt-3 max-w-sm">
            <Switch label="SMS сануулга авна" checked={!p.smsOptOut} onChange={(v) => void setSms(v)} />
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void save()}>Хадгалах</Button>
          {me.role !== 'doctor' && (
            <Button variant="ghost" onClick={() => go('payments', 'all', `patient:${id}`)}>
              Төлбөр
            </Button>
          )}
          {me.role !== 'doctor' && <SellBundleButton patientId={id} onDone={() => history.reload()} />}
          {me.role !== 'doctor' && <LinkCodeButton patientId={id} />}
        </div>
      </Card>
      <SummaryCard patientId={p.id} />
      {me.role !== 'doctor' && <LinkRequests phone={p.phone} patientId={p.id} />}
      {me.role !== 'doctor' && <FamilyCard patientId={p.id} />}
      <Tabs
        label="Өвчтөний карт"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'history', label: 'Түүх' },
          { id: 'files', label: 'Зураг, баримт' },
          { id: 'notes', label: 'Тэмдэглэл' },
        ]}
      />
      {tab === 'history' ? (
        <Card testId="patient-history">
          <ErrorText>{history.error}</ErrorText>
          {history.data?.appointments.length === 0 && <Empty>Түүх алга.</Empty>}
          <ul className="flex flex-col gap-2">
            {history.data?.appointments.map((a) => (
              <li key={a.id} className="rounded-2xl bg-white/40 p-3 text-sm">
                <b>{dateTime(a.startsAt)}</b> · {a.serviceName} · {a.doctorName} · {STATUS_LABELS[a.status]}
                {a.cancelReason && <span> · {a.cancelReason}</span>}
                {a.visitNote && <p className="mt-1 text-ink-2">{a.visitNote}</p>}
              </li>
            ))}
          </ul>
          {(history.data?.invoices.length ?? 0) > 0 && <h3 className="mt-4 mb-2 font-extrabold">Нэхэмжлэх</h3>}
          <ul className="flex flex-col gap-2">
            {history.data?.invoices.map((i) => (
              <li key={i.id} className="flex items-center justify-between rounded-2xl bg-white/40 p-3 text-sm">
                <span>
                  {date(i.createdAt)} · {money(i.total)} · төлсөн {money(i.paid)}
                </span>
                <Button size="sm" variant="ghost" onClick={() => go('payments', 'all', i.id)}>
                  Нээх
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : tab === 'notes' ? (
        <Card testId="patient-notes-card">
          <PatientNotes
            client={client}
            patientId={id}
            meId={me.id}
            appointments={(history.data?.appointments ?? []).map((a) => ({
              id: a.id,
              label: `${dateTime(a.startsAt)} ${a.serviceName}`,
            }))}
          />
        </Card>
      ) : (
        <FilesTab
          patientId={id}
          visits={(history.data?.appointments ?? [])
            .filter((a) => a.visitId)
            .map((a) => ({ id: a.visitId ?? '', label: `${date(a.startsAt)} ${a.serviceName}` }))}
        />
      )}
    </>
  );
}
