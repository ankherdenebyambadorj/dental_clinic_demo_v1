import { BranchesCard } from './BranchesCard';
import { BundlesCard } from './BundlesCard';
import { ClinicInfoCard } from './ClinicInfoCard';
import { CodeSignInCard } from './CodeSignInCard';
import { DicomCard } from './DicomCard';
import { DoctorScheduleCard } from './DoctorScheduleCard';
import { ExternalServicesCard } from './ExternalServicesCard';
import { HolidaysCard } from './HolidaysCard';
import { RoomsCard } from './RoomsCard';
import { ServicesCard } from './ServicesCard';
import { SocialHoursCard } from './SocialHoursCard';
import { WebsiteMediaCard } from './WebsiteMediaCard';

/** "Эмнэлэг" tab, admin only. Things with history are switched off, never deleted. */
export function ClinicTab() {
  return (
    <>
      <ClinicInfoCard />
      <SocialHoursCard />
      <WebsiteMediaCard />
      <BranchesCard />
      <RoomsCard />
      <ServicesCard readOnly={false} />
      <BundlesCard />
      <DoctorScheduleCard />
      <HolidaysCard />
      <CodeSignInCard />
      <DicomCard />
      <ExternalServicesCard />
    </>
  );
}
