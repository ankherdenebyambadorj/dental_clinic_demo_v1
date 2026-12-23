import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import type { WeekHours } from '../../lib/types';
import { WeekHoursEditor } from '../clinic-setup/WeekHoursEditor';
import { Card, Dialog } from '../shell/ui';
import { useToast } from '../shell/toast';
import { useStaff } from '../staff/context';

/** A first guess for someone who has not answered yet: Monday to Friday, 09:00–18:00. */
const WEEKDAYS_9_18: WeekHours = {
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '18:00'],
};

/** Own work days and hours (admin, reception). The server checks at least one day and from < to. */
function WorkHoursForm(props: { initial: WeekHours; onSaved: () => void; saveLabel?: string }) {
  const { token, refreshMe } = useStaff();
  const toast = useToast();
  const [hours, setHours] = useState<WeekHours>(props.initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/me/work-hours', { token, method: 'PUT', body: { workHours: hours } });
      toast('Ажлын цагийг хадгаллаа');
      refreshMe();
      props.onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="flex flex-col gap-3"
      data-testid="work-hours-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <WeekHoursEditor value={hours} onChange={setHours} />
      {error && <p className="note-bad text-sm">{error}</p>}
      <button type="submit" className={props.saveLabel ? 'btn w-full' : 'btn self-start'} disabled={busy}>
        {props.saveLabel ?? 'Хадгалах'}
      </button>
    </form>
  );
}

/** Asked once after the first sign-in of an admin or reception member who has no hours yet. */
export function FirstWorkHoursDialog() {
  const { me } = useStaff();
  const [closed, setClosed] = useState(false);
  if (!me.needsWorkHours || closed) return null;
  return (
    <Dialog
      title={`Тавтай морил, ${me.fullName || me.email}!`}
      eyebrow="Анх нэвтрэх · 1 алхам"
      onClose={() => setClosed(true)}
    >
      <p className="muted mb-3 text-sm">
        Долоо хоногийн ажлын өдөр, цагаа оруулна уу. Дараа нь Профайл → Хуваарь, чөлөө хэсгээс өөрчилж болно.
      </p>
      <WorkHoursForm initial={WEEKDAYS_9_18} onSaved={() => setClosed(true)} saveLabel="Хадгалаад эхлэх" />
    </Dialog>
  );
}

/** Профайл → Хуваарь, чөлөө: change own hours later. Doctors' hours are set by the admin. */
export function WorkHoursCard() {
  const { me } = useStaff();
  if (me.role === 'doctor') return null;
  const initial = me.workHours && Object.keys(me.workHours).length > 0 ? me.workHours : WEEKDAYS_9_18;
  return (
    <Card title="Миний ажлын цаг" testId="work-hours-card">
      <WorkHoursForm key={JSON.stringify(initial)} initial={initial} onSaved={() => undefined} />
    </Card>
  );
}
