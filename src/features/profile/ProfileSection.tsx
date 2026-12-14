import { AuditTab } from '../audit/AuditTab';
import { ClinicTab } from '../clinic-setup/ClinicTab';
import { ReportsTab } from '../reports/ReportsTab';
import { useStaff } from '../staff/context';
import { WebsiteTab } from '../website-admin/WebsiteTab';
import { RequestsTab, ScheduleTab, TvTab } from '../team-desk/StaffTeamTabs';
import { MyProfile } from './MyProfile';
import { SettingsTab } from './SettingsTab';
import { TeamTab } from './TeamTab';

/** Профайл / Эмч нар / Тохиргоо / Хуваарь / ТВ / Хүсэлт, Эмнэлэг, Вэбсайт, Аудит (admin only). */
export function ProfileSection({ tab }: { tab: string }) {
  const { me } = useStaff();
  if (tab === 'team') return <TeamTab />;
  if (tab === 'settings') return <SettingsTab />;
  if (tab === 'schedule') return <ScheduleTab />;
  if (tab === 'tv' && me.role !== 'doctor') return <TvTab />;
  if (tab === 'requests' && me.role === 'admin') return <RequestsTab />;
  if (tab === 'reports' && me.role === 'admin') return <ReportsTab />;
  if (tab === 'clinic' && me.role === 'admin') return <ClinicTab />;
  if (tab === 'website' && me.role === 'admin') return <WebsiteTab />;
  if (tab === 'audit' && me.role === 'admin') return <AuditTab />;
  return <MyProfile />;
}
