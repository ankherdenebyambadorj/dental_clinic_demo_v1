import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { ServicesCard } from '../clinic-setup/ServicesCard';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { PlansTab } from './PlansTab';

type FinishedVisit = {
  id: string;
  patientId: string;
  finishedAt: string;
  patientName: string;
  doctorName: string;
  serviceName: string;
  invoiceId: string | null;
  total: number | null;
  paid: number | null;
  balance: number | null;
};

export function TreatmentSection({ tab }: { tab: string }) {
  const { me } = useStaff();
  if (tab === 'visits') return <VisitsTab />;
  if (tab === 'services') return <ServicesCard readOnly={me.role !== 'admin'} />;
  return <PlansTab />;
}

/** Finished visits with their invoices (money hidden from doctors). */
function VisitsTab() {
  const { token, me, go } = useStaff();
  const visits = useApi<{ visits: FinishedVisit[] }>('/visits', token);
  return (
    <Card title="Дууссан үзлэг (сүүлийн 90 хоног)" testId="visits">
      <ErrorText>{visits.error}</ErrorText>
      {visits.data?.visits.length === 0 && <Empty>Дууссан үзлэг алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {visits.data?.visits.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3">
            <span className="flex-1">
              <b>{v.finishedAt ? dateTime(v.finishedAt) : ''}</b> {v.patientName} · {v.serviceName} · {v.doctorName}
            </span>
            {v.total !== null && (
              <span className="text-sm">
                {money(v.total)}
                {v.balance ? ` · үлдэгдэл ${money(v.balance)}` : ' · төлөгдсөн'}
              </span>
            )}
            {me.role !== 'doctor' && v.invoiceId && (
              <Button size="sm" onClick={() => go('payments', 'all', v.invoiceId ?? '')}>
                Нэхэмжлэх
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => go('patients', 'all', v.patientId)}>
              Карт
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
