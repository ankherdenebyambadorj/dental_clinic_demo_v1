import { Card } from '../shell/ui';
import { useStaff } from '../staff/context';
import { MySchedule } from './MySchedule';
import { RequestsAdmin, Timesheet } from './RequestsAdmin';
import { useStaffClient } from './staffClient';
import { TvLinks } from './TvLinks';
import { WorkHoursCard } from './WorkHours';

/** Профайл → Хуваарь, чөлөө: everyone's own two weeks and requests. */
export function ScheduleTab() {
  const { me } = useStaff();
  const client = useStaffClient();
  return (
    <div className="flex flex-col gap-4">
      <Card title="Миний хуваарь, чөлөө" testId="schedule-card">
        <MySchedule client={client} me={me} />
      </Card>
      <WorkHoursCard />
    </div>
  );
}

/** Профайл → Хүсэлт, ирц (admin): pending requests and the month's hours. */
export function RequestsTab() {
  const client = useStaffClient();
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Чөлөө, ээлжийн хүсэлт" testId="requests-card">
        <RequestsAdmin client={client} />
      </Card>
      <Card title="Ирцийн цаг" testId="timesheet-card">
        <Timesheet client={client} />
      </Card>
    </div>
  );
}

/** Профайл → Хүлээлгийн ТВ (admin, reception). */
export function TvTab() {
  const { me } = useStaff();
  const client = useStaffClient();
  return (
    <Card title="Хүлээлгийн ТВ" testId="tv-card">
      <TvLinks client={client} myBranchId={me.branchId} />
    </Card>
  );
}
