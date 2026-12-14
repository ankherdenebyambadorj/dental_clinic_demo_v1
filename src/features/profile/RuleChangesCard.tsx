import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { addDays, dayLabel, isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Rules = { freeHours: number; lockHours: number; maxMoves: number; noShowLimit: number; noShowWindowDays: number };
type Change = Rules & { id: string; effectiveFrom: string; appliedAt: string | null; cancelledAt: string | null };
type RuleKey = keyof Rules;

const FIELDS: { key: RuleKey; label: string }[] = [
  { key: 'freeHours', label: 'Чөлөөтэй цуцлах (цаг)' },
  { key: 'lockHours', label: 'Түгжих (цаг)' },
  { key: 'maxMoves', label: 'Шилжүүлэх дээд тоо' },
  { key: 'noShowLimit', label: 'Ирээгүй тооны хязгаар' },
  { key: 'noShowWindowDays', label: 'Ирээгүй тоолох хоног' },
];

/** New booking rules that start on a chosen date. Patients see a notice in the app beforehand. */
export function RuleChangesCard() {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<{ current: Rules; changes: Change[] }>('/booking-rules', token);
  const [draft, setDraft] = useState<Record<RuleKey, string> & { effectiveFrom: string }>();
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    if (!data.data) return;
    const c = data.data.current;
    setError(null);
    setDraft({
      effectiveFrom: addDays(isoDay(), 7),
      freeHours: String(c.freeHours),
      lockHours: String(c.lockHours),
      maxMoves: String(c.maxMoves),
      noShowLimit: String(c.noShowLimit),
      noShowWindowDays: String(c.noShowWindowDays),
    });
  };

  const save = async () => {
    if (!draft) return;
    setError(null);
    const body = {
      effectiveFrom: draft.effectiveFrom,
      ...Object.fromEntries(FIELDS.map((f) => [f.key, Number(draft[f.key] || 0)])),
    };
    try {
      await api('/booking-rules', { token, body });
      toast('Шинэ дүрмийг товлолоо');
      setDraft(undefined);
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const cancel = async (c: Change) => {
    try {
      await api(`/booking-rules/${c.id}`, { token, method: 'DELETE' });
      toast('Товлосон дүрмийг цуцаллаа');
      data.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const changes = data.data?.changes ?? [];
  return (
    <Card
      title="Захиалгын дүрэм өөрчлөх (огноотой)"
      testId="rule-changes-card"
      actions={
        !draft && (
          <Button size="sm" onClick={start}>
            + Шинэ дүрэм товлох
          </Button>
        )
      }
    >
      <ErrorText>{data.error}</ErrorText>
      {draft && (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-white/40 p-3">
          <Field label="Хэзээнээс хүчинтэй">
            <TextInput
              type="date"
              value={draft.effectiveFrom}
              onChange={(effectiveFrom) => setDraft({ ...draft, effectiveFrom })}
              ariaLabel="Хүчинтэй болох огноо"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            {FIELDS.map((f) => (
              <Field key={f.key} label={f.label}>
                <TextInput
                  value={draft[f.key]}
                  onChange={(v) => setDraft({ ...draft, [f.key]: v.replace(/\D/g, '').slice(0, 4) })}
                  inputMode="numeric"
                  ariaLabel={f.label}
                />
              </Field>
            ))}
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="flex gap-2">
            <Button onClick={() => void save()}>Товлох</Button>
            <Button variant="ghost" onClick={() => setDraft(undefined)}>
              Болих
            </Button>
          </div>
        </div>
      )}
      {data.data && changes.length === 0 && <Empty>Товлосон өөрчлөлт алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {changes.map((c) => (
          <li
            key={c.id}
            data-testid="rule-change"
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3"
          >
            <span className="flex-1 text-sm">
              <span className="font-bold">{dayLabel(c.effectiveFrom)}-аас</span> · цуцлах {c.freeHours} цаг, түгжих{' '}
              {c.lockHours} цаг, шилжүүлэх {c.maxMoves}, ирээгүй {c.noShowLimit}/{c.noShowWindowDays} хоног
            </span>
            {c.cancelledAt ? (
              <span className="pill pill-bad">Цуцалсан</span>
            ) : c.appliedAt ? (
              <span className="pill pill-ok">Хүчинтэй болсон</span>
            ) : (
              <>
                <span className="pill pill-warn">Хүлээгдэж буй</span>
                <Button size="sm" variant="ghost" onClick={() => void cancel(c)}>
                  Цуцлах
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
