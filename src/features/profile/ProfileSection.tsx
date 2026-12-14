import { AuditTab } from '../audit/AuditTab';
import { ClinicTab } from '../clinic-setup/ClinicTab';
import { useStaff } from '../staff/context';
import { MyProfile } from './MyProfile';
import { SettingsTab } from './SettingsTab';
import { TeamTab } from './TeamTab';

/** Профайл / Эмч нар / Тохиргоо / Эмнэлэг (admin only). */
export function ProfileSection({ tab }: { tab: string }) {
  const { me } = useStaff();
  if (tab === 'team') return <TeamTab />;
  if (tab === 'settings') return <SettingsTab />;
  if (tab === 'clinic' && me.role === 'admin') return <ClinicTab />;
  if (tab === 'audit' && me.role === 'admin') return <AuditTab />;
  return <MyProfile />;
}
