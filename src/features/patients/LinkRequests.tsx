import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { PatientListItem } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Select } from '../shell/ui';
import { useStaff } from '../staff/context';

type LinkAccount = { id: string; phone: string; fullName: string; email: string; createdAt: string };

/** Google sign-in link requests from the patient app: confirm to a patient record or reject. */
export function LinkRequests({ phone, patientId }: { phone?: string; patientId?: string }) {
  const { token, refreshBadges } = useStaff();
  const toast = useToast();
  const links = useApi<{ accounts: LinkAccount[] }>('/patient-links?status=pending', token);
  const mine = (links.data?.accounts ?? []).filter((a) => !phone || a.phone === phone);
  if (mine.length === 0) return null;

  const review = async (id: string, kind: 'confirm' | 'reject', target?: string) => {
    try {
      await api(`/patient-links/${id}/${kind}`, { token, body: kind === 'confirm' ? { patientId: target } : {} });
      toast(kind === 'confirm' ? 'Холболтыг баталгаажууллаа' : 'Хүсэлтийг татгалзлаа');
      links.reload();
      refreshBadges();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <Card title="Google холбох хүсэлт" testId="link-requests">
      <ul className="flex flex-col gap-3">
        {mine.map((a) => (
          <LinkRow key={a.id} account={a} patientId={patientId} onReview={review} />
        ))}
      </ul>
    </Card>
  );
}

function LinkRow(props: {
  account: LinkAccount;
  patientId?: string;
  onReview: (id: string, kind: 'confirm' | 'reject', target?: string) => void;
}) {
  const { token } = useStaff();
  const a = props.account;
  const matches = useApi<{ patients: PatientListItem[] }>(props.patientId ? null : `/patients?q=${a.phone}`, token);
  const [target, setTarget] = useState(props.patientId ?? '');
  return (
    <li className="rounded-2xl bg-white/10 p-3" data-testid="link-request">
      <div className="font-medium">
        {a.fullName || 'Нэргүй'} · {a.phone}
      </div>
      <div className="text-xs text-white/80">{dateTime(a.createdAt)}</div>
      {!props.patientId && (
        <div className="mt-2">
          <Select
            ariaLabel="Холбох өвчтөн"
            value={target}
            onChange={setTarget}
            options={[
              { value: '', label: 'Холбох өвчтөнөө сонгоно уу' },
              ...(matches.data?.patients ?? []).map((p) => ({ value: p.id, label: `${p.fullName} · ${p.phone}` })),
            ]}
          />
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <Button size="sm" disabled={!target} onClick={() => props.onReview(a.id, 'confirm', target)}>
          Баталгаажуулах
        </Button>
        <Button size="sm" variant="danger" onClick={() => props.onReview(a.id, 'reject')}>
          Татгалзах
        </Button>
      </div>
    </li>
  );
}
