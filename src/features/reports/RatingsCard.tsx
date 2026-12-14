import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date, isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Card, Empty, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

type Rating = {
  visitId: string;
  stars: number;
  comment: string;
  publishConsent: boolean;
  approvedAt: string | null;
  createdAt: string;
  patientName: string;
  doctorName: string;
};
type Month = { count: number; average: number | null; ratings: Rating[] };

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/**
 * "Үйлчлүүлэгчийн үнэлгээ" (admin): ratings left in the patient app after a visit, per month.
 * A rating the patient agreed to publish goes on the website only after the admin approves it.
 */
export function RatingsCard() {
  const { token } = useStaff();
  const toast = useToast();
  const [month, setMonth] = useState(() => isoDay().slice(0, 7));
  const data = useApi<Month>(`/ratings?month=${month}`, token);
  const approve = async (visitId: string, approved: boolean) => {
    try {
      await api(`/ratings/${visitId}/approval`, { token, method: 'POST', body: { approved } });
      toast(approved ? 'Вэбсайтад гарлаа' : 'Вэбсайтаас авлаа');
      data.reload();
    } catch (err) {
      toast(errorMessage(err));
    }
  };
  return (
    <Card title="Үйлчлүүлэгчийн үнэлгээ" testId="ratings-card">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          className="field"
          type="month"
          aria-label="Үнэлгээний сар"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
        {data.data && data.data.count > 0 && (
          <span className="text-sm" data-testid="ratings-average">
            Дундаж <b>{data.data.average}</b> / 5 · {data.data.count} үнэлгээ
          </span>
        )}
      </div>
      <ErrorText>{data.error}</ErrorText>
      {data.data?.count === 0 && <Empty>Энэ сард үнэлгээ алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {data.data?.ratings.map((r) => (
          <li key={r.visitId} className="rounded-2xl bg-white/40 p-3 text-sm" data-testid="rating-row">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-amber-500" aria-label={`${r.stars} од`}>
                {stars(r.stars)}
              </span>
              <span className="flex-1">
                {r.patientName} → {r.doctorName} · {date(r.createdAt)}
              </span>
              <span className="muted text-xs">{r.publishConsent ? 'Нийтлэхийг зөвшөөрсөн' : 'Нийтлэхгүй'}</span>
            </div>
            {r.comment && <p className="mt-1">{r.comment}</p>}
            {r.publishConsent && (
              <div className="mt-2">
                <Switch
                  label="Вэбсайтад харуулах (нэргүй)"
                  checked={r.approvedAt !== null}
                  onChange={(v) => void approve(r.visitId, v)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
