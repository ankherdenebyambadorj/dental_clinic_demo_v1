import { Card } from '../shell/ui';
import { useStaff } from '../staff/context';
import { Announcements } from './Announcements';
import { Clock } from './Clock';
import { NotesInbox } from './NotesInbox';
import { useStaffClient } from './staffClient';

/** Нүүр: clock in/out, announcements and notes addressed to me. */
export function HomeTeamCards() {
  const { me, go } = useStaff();
  const client = useStaffClient();
  return (
    <>
      <Card title="Ирц" testId="clock-card">
        <Clock client={client} />
      </Card>
      <Card title="Мэдэгдэл" testId="announcements-card">
        <Announcements client={client} isAdmin={me.role === 'admin'} />
      </Card>
      <Card title="Надад ирсэн тэмдэглэл" testId="inbox-card">
        <NotesInbox client={client} onOpenPatient={(id) => go('patients', 'all', id)} />
      </Card>
    </>
  );
}
