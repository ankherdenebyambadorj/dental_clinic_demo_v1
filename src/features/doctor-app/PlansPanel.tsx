import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { Button, Card, Empty, ErrorText, Sheet } from '../mobile/ui';
import { useDoctor } from './context';
import type { Plan, PlanStep } from './types';
import { useLive } from './useLive';

const STEP_LABELS: Record<PlanStep['status'], string> = {
  planned: 'Төлөвлөсөн',
  done: 'Хийсэн',
  cancelled: 'Цуцалсан',
};
const input =
  'w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink placeholder-ink-3 outline-none focus:border-white';

/** Active treatment plans of this patient: new plan, steps with tooth and service, step done. */
export function PlansPanel({ patientId }: { patientId: string }) {
  const { change, canChange, download } = useDoctor();
  const plans = useLive<{ plans: Plan[] }>(`/treatment-plans?status=active&patientId=${patientId}`);
  const [title, setTitle] = useState('');
  const [stepFor, setStepFor] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const act = async (path: string, body: object, method?: 'PATCH') => {
    setError(null);
    try {
      await change(path, body, method);
      plans.reload();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  };

  return (
    <>
      <ErrorText text={plans.error ?? error} />
      {plans.data?.plans.length === 0 && (
        <Card>
          <Empty text="Идэвхтэй төлөвлөгөө алга." />
        </Card>
      )}
      {plans.data?.plans.map((p) => (
        <Card key={p.id} testId="plan">
          <h3 className="mb-2 font-extrabold">{p.title}</h3>
          <ol className="mb-3 flex flex-col gap-2">
            {p.steps.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/40 px-3 py-2">
                <span className={s.status === 'cancelled' ? 'line-through opacity-60' : ''}>
                  {s.seq}. {s.serviceName ?? (s.note || 'Алхам')}
                  {s.tooth ? ` · шүд ${s.tooth}` : ''}
                  <span className="block text-xs text-ink-2">ойролцоогоор {money(s.price)}</span>
                </span>
                {s.status === 'planned' ? (
                  <Button
                    disabled={!canChange}
                    className="px-3 py-1.5 text-sm"
                    onClick={() => void act(`/treatment-steps/${s.id}`, { status: 'done' }, 'PATCH')}
                  >
                    Хийсэн
                  </Button>
                ) : (
                  <span className="text-xs">{STEP_LABELS[s.status]}</span>
                )}
              </li>
            ))}
          </ol>
          <PlanTotals steps={p.steps} />
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="flex-1" disabled={!canChange} onClick={() => setStepFor(p)}>
              + Алхам
            </Button>
            <Button
              variant="ghost"
              className="flex-1"
              disabled={!canChange}
              onClick={() => void act(`/treatment-plans/${p.id}/finish`, {})}
            >
              Дуусгах
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              disabled={!canChange}
              onClick={() =>
                void download(`/treatment-plans/${p.id}/pdf`, 'emchilgeenii-tolovlogoo.pdf').catch((err: unknown) =>
                  setError(errorMessage(err)),
                )
              }
            >
              Өвчтөнд PDF
            </Button>
          </div>
        </Card>
      ))}
      <Card>
        <div className="flex gap-2">
          <input
            className={input}
            placeholder="Шинэ төлөвлөгөөний нэр"
            aria-label="Шинэ төлөвлөгөөний нэр"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button
            disabled={!canChange || !title.trim()}
            onClick={async () => {
              if (await act('/treatment-plans', { patientId, title: title.trim() })) setTitle('');
            }}
          >
            Нэмэх
          </Button>
        </div>
      </Card>
      {stepFor && (
        <StepSheet
          plan={stepFor}
          onClose={() => setStepFor(null)}
          onSave={async (body) => {
            if (await act(`/treatment-plans/${stepFor.id}/steps`, body)) setStepFor(null);
          }}
        />
      )}
    </>
  );
}

/** Approximate total and what is left, as on the patient's PDF. */
function PlanTotals({ steps }: { steps: PlanStep[] }) {
  const live = steps.filter((s) => s.status !== 'cancelled');
  const total = live.reduce((sum, s) => sum + s.price, 0);
  const left = live.filter((s) => s.status === 'planned').reduce((sum, s) => sum + s.price, 0);
  return (
    <p className="mb-3 text-sm" data-testid="plan-totals">
      Нийт ойролцоогоор <b>{money(total)}</b> · үлдсэн <b>{money(left)}</b>
    </p>
  );
}

type Service = { id: string; name: string; price: number; active: boolean };

function StepSheet(props: { plan: Plan; onClose: () => void; onSave: (body: object) => Promise<void> }) {
  const services = useLive<{ services: Service[] }>('/services');
  const [serviceId, setServiceId] = useState('');
  const [tooth, setTooth] = useState('');
  const [note, setNote] = useState('');
  const body = {
    ...(serviceId ? { serviceId } : {}),
    ...(tooth ? { tooth: Number(tooth) } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  };
  return (
    <Sheet title={`${props.plan.title}: алхам нэмэх`} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <ErrorText text={services.error} />
        <select
          aria-label="Үйлчилгээ"
          className={`${input} [&>option]:text-ink`}
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
        >
          <option value="">Үйлчилгээ сонгох</option>
          {services.data?.services
            .filter((s) => s.active)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {money(s.price)}
              </option>
            ))}
        </select>
        <input
          className={input}
          inputMode="numeric"
          maxLength={2}
          placeholder="Шүдний дугаар (FDI, жишээ нь 36)"
          aria-label="Шүдний дугаар"
          value={tooth}
          onChange={(e) => setTooth(e.target.value.replace(/\D/g, ''))}
        />
        <input
          className={input}
          placeholder="Тэмдэглэл"
          aria-label="Тэмдэглэл"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button disabled={!serviceId && !note.trim()} onClick={() => void props.onSave(body)}>
          Хадгалах
        </Button>
      </div>
    </Sheet>
  );
}
