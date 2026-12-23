import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date, dateTime, time } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type FreeGap = { id: string; doctorName: string; startsAt: string; endsAt: string };
type Transfer = {
  id: string;
  reason: string;
  startsAt: string;
  patientName: string;
  fromDoctorName: string;
  toDoctorName: string;
};

/** Polls a list every 30 seconds, like the other reception cards. */
function usePolled<T>(path: string) {
  const { token } = useStaff();
  const data = useApi<T>(path, token);
  const { reload } = data;
  useEffect(() => {
    const timer = setInterval(reload, 30_000);
    return () => clearInterval(timer);
  }, [reload]);
  return data;
}

/** Reception and admin: doctors who can take a patient now, and transfer requests to decide. */
export function DoctorSignals({ onChanged }: { onChanged?: () => void }) {
  return (
    <>
      <FreeGaps />
      <Transfers onChanged={onChanged} />
    </>
  );
}

function FreeGaps() {
  const { token } = useStaff();
  const toast = useToast();
  const gaps = usePolled<{ gaps: FreeGap[] }>('/free-gaps');
  const list = gaps.data?.gaps ?? [];
  const dismiss = async (id: string) => {
    try {
      await api(`/free-gaps/${id}/dismiss`, { token, body: {} });
      gaps.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  if (list.length === 0 && !gaps.error) return null;
  return (
    <Card title="Өвчтөн авч болно" testId="free-gaps">
      <ErrorText>{gaps.error}</ErrorText>
      <ul className="flex flex-col gap-2">
        {list.map((g) => (
          <li key={g.id} className="glass-item flex flex-wrap items-center gap-2 p-3 text-sm">
            <span className="flex-1">
              <b>{g.doctorName}</b>
              <span className="block text-ink-2">
                {date(g.startsAt)} · {time(g.startsAt)}–{time(g.endsAt)} сул
              </span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => void dismiss(g.id)}>
              Ойлголоо
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Transfers({ onChanged }: { onChanged?: () => void }) {
  const { token, refreshBadges } = useStaff();
  const toast = useToast();
  const requests = usePolled<{ requests: Transfer[] }>('/transfer-requests');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const list = requests.data?.requests ?? [];

  const decide = async (id: string, what: 'approve' | 'reject', done: string) => {
    try {
      await api(`/transfer-requests/${id}/${what}`, { token, body: what === 'reject' ? { note: note.trim() } : {} });
      toast(done);
      setRejecting(null);
      setNote('');
      requests.reload();
      onChanged?.();
      refreshBadges();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  if (list.length === 0 && !requests.error) return null;
  return (
    <Card title="Шилжүүлэх хүсэлт" testId="transfer-requests">
      <ErrorText>{requests.error}</ErrorText>
      {list.length === 0 && <Empty>Хүсэлт алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {list.map((t) => (
          <li key={t.id} className="glass-item flex flex-col gap-2 p-3 text-sm">
            <span>
              <b>{t.patientName}</b> · {dateTime(t.startsAt)}
              <span className="block text-ink-2">
                {t.fromDoctorName} → {t.toDoctorName}
              </span>
              <span className="block">{t.reason}</span>
            </span>
            {rejecting === t.id ? (
              <div className="flex flex-wrap gap-2">
                <TextInput
                  value={note}
                  onChange={setNote}
                  placeholder="Татгалзах шалтгаан"
                  ariaLabel="Татгалзах шалтгаан"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!note.trim()}
                  onClick={() => void decide(t.id, 'reject', 'Хүсэлтээс татгалзлаа')}
                >
                  Татгалзах
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void decide(t.id, 'approve', 'Шилжүүллээ. Өвчтөнд мэдэгдээрэй')}>
                  Зөвшөөрөх
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRejecting(t.id)}>
                  Татгалзах
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
