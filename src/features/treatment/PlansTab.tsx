import { useState } from 'react';
import { api, downloadFile, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { PatientListItem } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, Select, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { ToothChart, type ToothMark } from './ToothChart';

type Step = {
  id: string;
  tooth: number | null;
  status: 'planned' | 'done' | 'cancelled';
  price: number;
  serviceName: string | null;
  note: string;
};
type Plan = { id: string; title: string; patientId: string; patientName: string; doctorName: string; steps: Step[] };

/** Active treatment plans with a tooth chart. Doctors and admin edit; reception reads. */
export function PlansTab() {
  const { token, me, go } = useStaff();
  const toast = useToast();
  const plans = useApi<{ plans: Plan[] }>('/treatment-plans?status=active', token);
  const [adding, setAdding] = useState(false);
  const [stepFor, setStepFor] = useState<Plan | null>(null);
  const canWrite = me.role !== 'reception';

  const act = async (path: string, body: object, done: string, method?: string) => {
    try {
      await api(path, { token, body, method });
      toast(done);
      plans.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <>
      {canWrite && (
        <div>
          <Button onClick={() => setAdding(true)}>+ Шинэ төлөвлөгөө</Button>
        </div>
      )}
      <ErrorText>{plans.error}</ErrorText>
      {plans.data?.plans.length === 0 && (
        <Card>
          <Empty>Идэвхтэй төлөвлөгөө алга.</Empty>
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {plans.data?.plans.map((p) => {
          const marks: Partial<Record<number, ToothMark>> = {};
          for (const s of p.steps)
            if (s.tooth && s.status !== 'cancelled') marks[s.tooth] = s.status === 'done' ? 'done' : 'planned';
          const live = p.steps.filter((s) => s.status !== 'cancelled');
          const total = live.reduce((sum, s) => sum + s.price, 0);
          const left = live.filter((s) => s.status === 'planned').reduce((sum, s) => sum + s.price, 0);
          return (
            <Card
              key={p.id}
              testId="plan-card"
              title={`${p.title} · ${p.patientName}`}
              actions={
                <Button size="sm" variant="ghost" onClick={() => go('patients', 'all', p.patientId)}>
                  Карт
                </Button>
              }
            >
              <p className="mb-2 text-sm text-ink-2">
                {p.doctorName} · Нийт ойролцоогоор {money(total)} · үлдсэн {money(left)}
              </p>
              <ToothChart marks={marks} />
              <ul className="mt-3 flex flex-col gap-2">
                {p.steps.map((s) => (
                  <li
                    key={s.id}
                    className={`flex flex-wrap items-center gap-2 rounded-2xl bg-white/40 px-3 py-2 ${s.status === 'cancelled' ? 'opacity-50' : ''}`}
                  >
                    <span className="flex-1">
                      {s.tooth ? `${s.tooth}: ` : ''}
                      {s.serviceName ?? s.note} · ~{money(s.price)}
                    </span>
                    <span className="text-xs">
                      {{ planned: 'Төлөвлөсөн', done: 'Хийсэн', cancelled: 'Цуцалсан' }[s.status]}
                    </span>
                    {canWrite && s.status === 'planned' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            void act(`/treatment-steps/${s.id}`, { status: 'done' }, 'Хийсэн гэж тэмдэглэлээ', 'PATCH')
                          }
                        >
                          Хийсэн
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void act(`/treatment-steps/${s.id}`, { status: 'cancelled' }, 'Алхам цуцлагдлаа', 'PATCH')
                          }
                        >
                          Цуцлах
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void downloadFile(`/treatment-plans/${p.id}/pdf`, token, 'emchilgeenii-tolovlogoo.pdf').catch(
                      (err: unknown) => toast(errorMessage(err), 'error'),
                    )
                  }
                >
                  Өвчтөнд PDF
                </Button>
                {canWrite && (
                  <>
                    <Button size="sm" onClick={() => setStepFor(p)}>
                      + Алхам
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void act(`/treatment-plans/${p.id}/finish`, {}, 'Төлөвлөгөө дууслаа')}
                    >
                      Төлөвлөгөө дуусгах
                    </Button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {adding && <NewPlanDialog onClose={() => setAdding(false)} onDone={plans.reload} />}
      {stepFor && <NewStepDialog plan={stepFor} onClose={() => setStepFor(null)} onDone={plans.reload} />}
    </>
  );
}

function NewPlanDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { token } = useStaff();
  const [q, setQ] = useState('');
  const [patient, setPatient] = useState<PatientListItem | null>(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const found = useApi<{ patients: PatientListItem[] }>(
    q.trim().length > 1 ? `/patients?q=${encodeURIComponent(q.trim())}` : '/patients',
    token,
  );
  const save = async () => {
    try {
      await api('/treatment-plans', { token, body: { patientId: patient?.id, title } });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title="Шинэ төлөвлөгөө" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <TextInput value={q} onChange={setQ} placeholder="Өвчтөн хайх" ariaLabel="Өвчтөн хайх" />
        <Select
          ariaLabel="Өвчтөн"
          value={patient?.id ?? ''}
          onChange={(id) => setPatient(found.data?.patients.find((p) => p.id === id) ?? null)}
          options={[
            { value: '', label: 'Өвчтөн сонгох' },
            ...(found.data?.patients ?? []).map((p) => ({ value: p.id, label: `${p.fullName} · ${p.phone}` })),
          ]}
        />
        <Field label="Төлөвлөгөөний нэр">
          <TextInput
            value={title}
            onChange={setTitle}
            placeholder="Жишээ: Суваг эмчилгээ 2 шүд"
            ariaLabel="Төлөвлөгөөний нэр"
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button disabled={!patient || !title.trim()} onClick={() => void save()}>
          Үүсгэх
        </Button>
      </div>
    </Dialog>
  );
}

function NewStepDialog({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: () => void }) {
  const { token, services } = useStaff();
  const [tooth, setTooth] = useState<number | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    try {
      await api(`/treatment-plans/${plan.id}/steps`, { token, body: { serviceId, ...(tooth ? { tooth } : {}) } });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title={`Алхам нэмэх · ${plan.patientName}`} onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        <ToothChart marks={{}} selected={tooth} onPick={setTooth} />
        <Select
          ariaLabel="Үйлчилгээ"
          value={serviceId}
          onChange={setServiceId}
          options={[
            { value: '', label: 'Үйлчилгээ сонгох' },
            ...services.filter((s) => s.active).map((s) => ({ value: s.id, label: `${s.name} · ${money(s.price)}` })),
          ]}
        />
        <ErrorText>{error}</ErrorText>
        <Button disabled={!serviceId} onClick={() => void save()}>
          Нэмэх
        </Button>
      </div>
    </Dialog>
  );
}
