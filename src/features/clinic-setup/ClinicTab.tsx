import { BranchesCard } from './BranchesCard';
import { ClinicInfoCard } from './ClinicInfoCard';
import { DoctorScheduleCard } from './DoctorScheduleCard';
import { MaterialsCard } from './MaterialsCard';
import { RoomsCard } from './RoomsCard';
import { ServicesCard } from './ServicesCard';

/** "Эмнэлэг" tab, admin only. Things with history are switched off, never deleted. */
export function ClinicTab() {
  return (
    <>
      <ClinicInfoCard />
      <BranchesCard />
      <RoomsCard />
      <ServicesCard readOnly={false} />
      <MaterialsCard />
      <DoctorScheduleCard />
    </>
  );
}
