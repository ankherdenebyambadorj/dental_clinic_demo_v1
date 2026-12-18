import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import { usePrefs } from '../shell/prefs';
import { useToast } from '../shell/toast';
import { Button, Card, Chip, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { RefundApprovalCard } from './RefundApprovalCard';
import { RuleChangesCard } from './RuleChangesCard';

const LEADS = [5, 10, 15, 30] as const;

/** Device preferences for everyone, patient limits for the admin, and the saved clinic info (read-only). */
export function SettingsTab() {
  const { me, clinic } = useStaff();
  const { prefs, set } = usePrefs();
  return (
    <>
      <Card title="Тохиргоо" testId="prefs-card">
        <div className="flex flex-col gap-3">
          {me.role === 'reception' && (
            <>
              <Switch
                label="Залгах сануулга"
                checked={prefs.callReminders}
                onChange={(callReminders) => set({ callReminders })}
              />
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Сануулах хугацаа">
                <span className="text-sm">Хэдэн минутын өмнө:</span>
                {LEADS.map((m) => (
                  <Chip key={m} active={prefs.leadMinutes === m} onClick={() => set({ leadMinutes: m })}>
                    {m} мин
                  </Chip>
                ))}
              </div>
            </>
          )}
          {me.role !== 'doctor' && (
            <Switch
              label="⚠️ тэмдэгтэй шинэ захиалгын дуут дохио"
              checked={prefs.requestSound}
              onChange={(requestSound) => set({ requestSound })}
            />
          )}
          <Switch
            label="Хөдөлгөөнтэй дэвсгэр"
            checked={prefs.movingBackground}
            onChange={(movingBackground) => set({ movingBackground })}
          />
          <Switch label="3D хөдөлгөөн" checked={prefs.motion3d} onChange={(motion3d) => set({ motion3d })} />
        </div>
      </Card>
      {me.role === 'admin' && (
        <>
          <PatientLimits />
          <RuleChangesCard />
          <RefundApprovalCard />
        </>
      )}
      <Card title="Эмнэлгийн мэдээлэл" testId="clinic-readonly">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Row label="Нэр" value={clinic.name} />
          <Row label="Ресепшний утас" value={clinic.phone ?? '—'} />
          <Row label="Хаяг" value={clinic.address || '—'} />
          <Row label="Вэб сайт" value={clinic.siteUrl || '—'} />
        </dl>
      </Card>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/40 p-3">
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

type Limits = { freeHours: number; lockHours: number; maxMoves: number };

/** How late patients may cancel or move online. The server enforces the same numbers. */
function PatientLimits() {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<{ settings: Limits }>('/settings', token);
  const [draft, setD] = useDraft(data.data?.settings, (s) => ({
    freeHours: String(s.freeHours),
    lockHours: String(s.lockHours),
    maxMoves: String(s.maxMoves),
  }));
  const d = draft ?? { freeHours: '', lockHours: '', maxMoves: '' };
  const [error, setError] = useState<string | null>(null);
  const num = (v: string) => v.replace(/\D/g, '').slice(0, 4);
  const save = async () => {
    setError(null);
    try {
      await api('/settings', {
        token,
        method: 'PATCH',
        body: { freeHours: Number(d.freeHours), lockHours: Number(d.lockHours), maxMoves: Number(d.maxMoves) },
      });
      toast('Хадгаллаа');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Өвчтөний цуцлах, шилжүүлэх хязгаар" testId="limits-card">
      <ErrorText>{data.error}</ErrorText>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Чөлөөтэй цуцлах (цаг өмнө)">
          <TextInput
            value={d.freeHours}
            onChange={(v) => setD({ ...d, freeHours: num(v) })}
            inputMode="numeric"
            ariaLabel="Чөлөөтэй цуцлах цаг"
          />
        </Field>
        <Field label="Түгжих (цаг өмнө)">
          <TextInput
            value={d.lockHours}
            onChange={(v) => setD({ ...d, lockHours: num(v) })}
            inputMode="numeric"
            ariaLabel="Түгжих цаг"
          />
        </Field>
        <Field label="Шилжүүлэх дээд тоо">
          <TextInput
            value={d.maxMoves}
            onChange={(v) => setD({ ...d, maxMoves: num(v) })}
            inputMode="numeric"
            ariaLabel="Шилжүүлэх дээд тоо"
          />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Card>
  );
}
