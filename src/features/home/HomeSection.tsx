import { useState } from 'react';
import { isoDay, time } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { DayAppointment } from '../../lib/types';
import { STATUS_LABELS } from '../../lib/types';
import { Button, Card, Empty } from '../shell/ui';
import { useStaff } from '../staff/context';
import { AdminCards } from './AdminCards';
import { CallReminders } from './CallReminders';
import { TodayBoard } from './TodayBoard';

export function HomeSection({ tab }: { tab: string }) {
  const { me } = useStaff();
  const [refreshKey, setRefreshKey] = useState(0);
  if (me.role === 'admin') {
    return (
      <>
        <AdminCards period={tab} />
        {tab === 'today' && <TodayBoard roomTab={null} />}
      </>
    );
  }
  return (
    <div className="grid gap-4 xl:grid-cols-4">
      <div className="flex flex-col gap-4 xl:col-span-3">
        {me.role === 'doctor' && <NextPatient />}
        <TodayBoard roomTab={tab} refreshKey={refreshKey} />
      </div>
      {me.role === 'reception' && (
        <div>
          <CallReminders onChanged={() => setRefreshKey((k) => k + 1)} />
        </div>
      )}
    </div>
  );
}

/** Doctor: who is next (or in the chair now). */
function NextPatient() {
  const { token, go } = useStaff();
  const list = useApi<{ appointments: DayAppointment[] }>(`/appointments?date=${isoDay()}`, token);
  const [now] = useState(() => Date.now());
  const appts = list.data?.appointments ?? [];
  const next =
    appts.find((a) => a.status === 'in_treatment') ??
    appts.find((a) => a.status === 'arrived') ??
    appts.find((a) => ['confirmed', 'requested'].includes(a.status) && new Date(a.endsAt).getTime() > now);
  return (
    <Card title="Миний дараагийн өвчтөн" testId="next-patient">
      {!next && <Empty>Өнөөдөр дараагийн өвчтөн алга.</Empty>}
      {next && (
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-3xl font-semibold tabular-nums">{time(next.startsAt)}</span>
          <span className="flex-1">
            <span className="block text-lg font-medium">
              {next.patientName} {next.allergy && <span className="text-amber-200">⚠️ {next.allergy}</span>}
            </span>
            <span className="block text-sm text-white/80">
              {next.serviceName} · {next.roomName} · {STATUS_LABELS[next.status]}
            </span>
          </span>
          <Button variant="ghost" onClick={() => go('patients', 'all', next.patientId)}>
            Өвчтөний карт
          </Button>
        </div>
      )}
    </Card>
  );
}
