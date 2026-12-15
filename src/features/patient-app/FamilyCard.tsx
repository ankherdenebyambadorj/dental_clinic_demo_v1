import { ChevronRight, FileText, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { FileViewer } from '../mobile/FileViewer';
import { Card, Empty, ErrorText, Sheet } from '../mobile/ui';
import { usePatient } from './context';
import { formatDate, formatDateTime, formatMoney } from './format';
import { isUpcoming, totalBalance } from './HomeTab';
import { STATUS_LABELS, type Appointment, type Invoice, type PatientFile, type Treatment } from './types';

type Child = { id: string; fullName: string; birthDate: string | null };
type Overview = {
  child: Child;
  appointments: Appointment[];
  treatment: Treatment;
  invoices: Invoice[];
  files: PatientFile[];
};

/** "Миний хүүхдүүд": children reception linked to this patient. Read only. */
export function FamilyCard() {
  const { read, canChange } = usePatient();
  const [children, setChildren] = useState<Child[]>([]);
  const [open, setOpen] = useState<Child | null>(null);

  useEffect(() => {
    if (!canChange) return;
    let alive = true;
    read<{ children: Child[] }>('/me/family')
      .then((r) => alive && setChildren(r.children))
      // Optional card: without it the home screen still works.
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [read, canChange]);

  if (children.length === 0) return null;
  return (
    <Card testId="family-card">
      <h3 className="mb-2 flex items-center gap-2 font-extrabold">
        <Users aria-hidden className="h-5 w-5" />
        Миний хүүхдүүд
      </h3>
      <ul className="flex flex-col gap-2">
        {children.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => setOpen(c)}
              className="flex w-full items-center gap-3 rounded-2xl bg-white/45 px-4 py-3 text-left hover:bg-white/60"
            >
              <span className="flex-1 font-bold">{c.fullName}</span>
              <ChevronRight aria-hidden className="h-5 w-5" />
            </button>
          </li>
        ))}
      </ul>
      {open && <ChildSheet child={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function ChildSheet({ child, onClose }: { child: Child; onClose: () => void }) {
  const { read, canChange } = usePatient();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<PatientFile | null>(null);

  useEffect(() => {
    let alive = true;
    read<Overview>(`/me/family/${child.id}`)
      .then((r) => alive && setData(r))
      .catch((err: unknown) => alive && setError(err instanceof ApiError ? err.message : 'Ачаалж чадсангүй.'));
    return () => {
      alive = false;
    };
  }, [read, child.id]);

  const upcoming = data?.appointments.filter((a) => isUpcoming(a)) ?? [];
  const { done, total } = data?.treatment.progress ?? { done: 0, total: 0 };
  return (
    <Sheet title={child.fullName} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="child-overview">
        <ErrorText text={error} />
        {!data && !error && <p className="text-ink-2">Ачаалж байна…</p>}
        {data && (
          <>
            <p className="text-sm text-ink-2">Зөвхөн харах. Цаг захиалах, цуцлахыг ресепшнээр хийнэ.</p>
            <section>
              <h3 className="mb-1 font-extrabold">Ирэх цаг</h3>
              {upcoming.length === 0 && <p className="text-sm">Ирэх цаг алга.</p>}
              <ul className="flex flex-col gap-1 text-sm">
                {upcoming.map((a) => (
                  <li key={a.id} className="rounded-2xl bg-white/45 px-3 py-2">
                    <span className="font-bold">{formatDateTime(a.startsAt)}</span> · {a.serviceName} · {a.doctorName} ·{' '}
                    {STATUS_LABELS[a.status]}
                  </li>
                ))}
              </ul>
            </section>
            <section className="text-sm">
              <h3 className="mb-1 font-extrabold">Эмчилгээ</h3>
              <p>{total > 0 ? `${done}/${total} алхам хийгдсэн` : 'Идэвхтэй эмчилгээ алга.'}</p>
              <p data-testid="child-balance">Үлдэгдэл: {formatMoney(totalBalance(data.invoices))}</p>
            </section>
            <section>
              <h3 className="mb-1 font-extrabold">Зураг, баримт</h3>
              {data.files.length === 0 && <Empty text="Эмч хуваалцсан файл алга." />}
              <ul className="flex flex-col gap-1">
                {data.files.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => setFile(f)}
                      className="flex w-full items-center gap-2 rounded-2xl bg-white/45 px-3 py-2 text-left text-sm hover:bg-white/60"
                    >
                      <FileText aria-hidden className="h-4 w-4 shrink-0" />
                      <span className="flex-1 truncate">{f.originalName}</span>
                      <span className="text-ink-2">{formatDate(f.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
      {file && (
        <FileViewer
          file={file}
          getLink={(mode) => read<{ url: string }>(`/me/family/${child.id}/files/${file.id}/link?mode=${mode}`)}
          canDownload={canChange}
          onClose={() => setFile(null)}
        />
      )}
    </Sheet>
  );
}
