import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type RefundRequest = {
  id: string;
  invoiceId: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  requestedBy: string;
  requestedByName: string;
  decidedAt: string | null;
  decisionNote: string | null;
  patientName: string;
};

const STATUS: Record<RefundRequest['status'], { label: string; look: string }> = {
  pending: { label: 'Хүлээгдэж буй', look: 'pill-warn' },
  approved: { label: 'Зөвшөөрсөн', look: 'pill-ok' },
  rejected: { label: 'Татгалзсан', look: 'pill-bad' },
};

/** Large refunds wait here for a second admin. The server refuses the requester's own approval. */
export function RefundRequests() {
  const { token, me, go } = useStaff();
  const toast = useToast();
  const list = useApi<{ requests: RefundRequest[] }>('/refund-requests', token);
  const [rejecting, setRejecting] = useState<RefundRequest | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const approve = async (r: RefundRequest) => {
    try {
      await api(`/refund-requests/${r.id}/approve`, { token, method: 'POST' });
      toast('Буцаалтыг зөвшөөрч бүртгэлээ');
      list.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const reject = async () => {
    if (!rejecting) return;
    setError(null);
    try {
      await api(`/refund-requests/${rejecting.id}/reject`, { token, body: { note } });
      toast('Хүсэлтээс татгалзлаа');
      setRejecting(null);
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const rows = list.data?.requests ?? [];
  return (
    <Card title="Буцаалтын хүсэлт" testId="refund-requests">
      <ErrorText>{list.error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Хүсэлт алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows.map((r) => {
          const own = r.requestedBy === me.id;
          return (
            <li
              key={r.id}
              data-testid="refund-request"
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3"
            >
              <span className="flex-1">
                <span className="font-bold">{r.patientName}</span> · {money(r.amount)}
                <span className="muted block text-xs">
                  {r.requestedByName} · {dateTime(r.requestedAt)} · {r.reason}
                  {r.decisionNote ? ` · ${r.decisionNote}` : ''}
                </span>
              </span>
              <span className={`pill ${STATUS[r.status].look}`}>{STATUS[r.status].label}</span>
              <Button size="sm" variant="ghost" onClick={() => go('payments', 'all', r.invoiceId)}>
                Нэхэмжлэх
              </Button>
              {r.status === 'pending' && (
                <>
                  <Button
                    size="sm"
                    disabled={own}
                    title={own ? 'Өөр админ зөвшөөрнө' : undefined}
                    onClick={() => void approve(r)}
                  >
                    Зөвшөөрөх
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => (setNote(''), setError(null), setRejecting(r))}>
                    Татгалзах
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {rejecting && (
        <Dialog title="Хүсэлтээс татгалзах" onClose={() => setRejecting(null)}>
          <div className="flex flex-col gap-3">
            <Field label="Шалтгаан">
              <TextInput value={note} onChange={setNote} ariaLabel="Татгалзах шалтгаан" />
            </Field>
            <ErrorText>{error}</ErrorText>
            <Button variant="danger" disabled={!note.trim()} onClick={() => void reject()}>
              Татгалзах
            </Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
