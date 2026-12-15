import { useState } from 'react';
import { downloadFile, errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { DoctorPayCard } from './DoctorPayCard';
import { RatingsCard } from './RatingsCard';
import { lastMonth } from './month';

/** Профайл → Тайлан, цалин (admin): exports, the automatic monthly reports and doctor pay. */
export function ReportsTab() {
  return (
    <div className="flex flex-col gap-4">
      <ExportCard />
      <MonthlyReportsCard />
      <DoctorPayCard />
      <RatingsCard />
    </div>
  );
}

function ExportCard() {
  const { token } = useStaff();
  const toast = useToast();
  const [month, setMonth] = useState(lastMonth);
  const [error, setError] = useState<string | null>(null);
  const get = async (format: 'xlsx' | 'pdf') => {
    setError(null);
    try {
      await downloadFile(`/reports/export?month=${month}&format=${format}`, token, `tailan-${month}.${format}`);
      toast('Тайлан татагдлаа');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Тайлан татах" testId="export-card">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="field"
          type="month"
          aria-label="Тайлангийн сар"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
        <Button onClick={() => void get('xlsx')}>Excel (.xlsx)</Button>
        <Button variant="ghost" onClick={() => void get('pdf')}>
          PDF
        </Button>
      </div>
      <p className="muted mt-2 text-xs">Орлого, төлбөрийн хэлбэр, эмч тус бүрийн орлого, эмчийн цалин.</p>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function MonthlyReportsCard() {
  const { token } = useStaff();
  const list = useApi<{ reports: { month: string; createdAt: string }[] }>('/reports/monthly', token);
  const [error, setError] = useState<string | null>(null);
  const reports = Array.isArray(list.data?.reports) ? list.data.reports : [];
  const get = (month: string, format: 'xlsx' | 'pdf') =>
    downloadFile(`/reports/monthly/${month}?format=${format}`, token, `sariin-tailan-${month}.${format}`).catch(
      (err: unknown) => setError(errorMessage(err)),
    );
  return (
    <Card title="Сарын тайлан (сар бүрийн 1-нд бэлдэгдэнэ)" testId="monthly-reports">
      <ErrorText>{list.error ?? error}</ErrorText>
      {list.data && reports.length === 0 && <Empty>Тайлан алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {reports.map((r) => (
          <li
            key={r.month}
            data-testid="monthly-report"
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/40 p-3"
          >
            <span className="flex-1">
              <b>{r.month.replace('-', '.')}</b>
              <span className="muted block text-xs">Бэлдсэн: {dateTime(r.createdAt)}</span>
            </span>
            <Button size="sm" onClick={() => void get(r.month, 'xlsx')}>
              Excel
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void get(r.month, 'pdf')}>
              PDF
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
