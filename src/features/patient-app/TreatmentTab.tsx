import { Archive, FileDown, FileText, ImageIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { FileViewer } from '../mobile/FileViewer';
import { formatDate, formatMoney } from './format';
import { LetterButton } from './LetterButton';
import type { PatientFile } from './types';
import { Button, Card, Empty, ErrorText, Segments } from '../mobile/ui';

type Segment = 'progress' | 'files' | 'history';
const STEP_LABELS = { planned: 'Төлөвлөсөн', done: 'Хийгдсэн', cancelled: 'Цуцалсан' } as const;
const PLAN_LABELS = { active: 'Явагдаж байна', done: 'Дууссан', cancelled: 'Цуцалсан' } as const;

export function TreatmentTab() {
  const { download, canChange } = usePatient();
  const [segment, setSegment] = useState<Segment>('progress');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (path: string, name: string) => {
    setError(null);
    setBusy(true);
    try {
      await download(path, name);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Татаж чадсангүй. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Segments
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'progress', label: 'Явц' },
          { value: 'files', label: 'Зураг, баримт' },
          { value: 'history', label: 'Түүх' },
        ]}
      />
      {segment === 'progress' && <Progress />}
      {segment === 'files' && <Files />}
      {segment === 'history' && <History />}
      <ErrorText text={error} />
      <div className="grid grid-cols-1 gap-2">
        <Button
          variant="ghost"
          disabled={busy || !canChange}
          onClick={() => save('/me/treatment-summary.pdf', 'emchilgeenii-khuraangui.pdf')}
        >
          <FileDown aria-hidden className="h-4 w-4" />
          Эмчилгээний хураангуй (PDF)
        </Button>
        <Button
          variant="ghost"
          disabled={busy || !canChange}
          onClick={() => save('/me/export.zip', 'minii-medeelel.zip')}
        >
          <Archive aria-hidden className="h-4 w-4" />
          Бүх мэдээллээ татах
        </Button>
      </div>
    </div>
  );
}

function Progress() {
  const { data } = usePatient();
  const { plans, progress } = data.treatment;
  const next = data.treatment.next ?? null;
  if (plans.length === 0) return <Empty text="Эмчилгээний төлөвлөгөө алга." />;
  return (
    <>
      <Card>
        <p className="text-lg font-extrabold">
          {progress.done}/{progress.total} алхам хийгдсэн
        </p>
        {next && (
          <div className="mt-3 rounded-2xl bg-white/45 px-3 py-2" data-testid="next-step">
            <p className="text-sm text-ink-2">Дараагийн алхам</p>
            <p className="font-bold">
              {next.serviceName ?? next.planTitle}
              {next.tooth ? ` · шүд ${next.tooth}` : ''}
            </p>
            <p className="text-sm">Ойролцоогоор {formatMoney(next.price)}</p>
          </div>
        )}
      </Card>
      {plans.map((p) => (
        <Card key={p.id}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-extrabold">{p.title}</h3>
            <span className="rounded-full bg-white/60 px-3 py-1 text-xs">{PLAN_LABELS[p.status]}</span>
          </div>
          <p className="mb-2 text-sm text-ink-2">{p.doctorName}</p>
          <ol className="flex flex-col gap-1">
            {p.steps.map((s) => (
              <li
                key={s.id}
                className={`flex justify-between gap-2 ${s.status === 'cancelled' ? 'line-through opacity-60' : ''}`}
              >
                <span>
                  {s.seq}. {s.serviceName ?? 'Алхам'}
                  {s.tooth ? ` · шүд ${s.tooth}` : ''}
                </span>
                <span className="text-right text-sm">
                  {STEP_LABELS[s.status]}
                  {s.status === 'planned' && typeof s.price === 'number' && (
                    <span className="block text-xs text-ink-2">~{formatMoney(s.price)}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </>
  );
}

/** Files are loaded live and never kept for offline use. */
function Files() {
  const { read, canChange } = usePatient();
  const [files, setFiles] = useState<PatientFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<PatientFile | null>(null);

  useEffect(() => {
    if (!canChange) return;
    let alive = true;
    read<{ files: PatientFile[] }>('/me/files')
      .then((r) => alive && setFiles(r.files))
      .catch((err: unknown) => alive && setError(err instanceof ApiError ? err.message : 'Файл ачаалж чадсангүй.'));
    return () => {
      alive = false;
    };
  }, [read, canChange]);

  if (!canChange) return <Empty text="Интернэт алга. Зураг, баримтыг зөвхөн интернэттэй үед харна." />;
  if (error) return <ErrorText text={error} />;
  if (!files) return <p className="text-ink-2">Ачаалж байна…</p>;
  const images = files.filter((f) => f.mimeType.startsWith('image/') || f.mimeType === 'application/dicom');
  const pdfs = files.filter((f) => f.mimeType === 'application/pdf');
  if (files.length === 0) return <Empty text="Эмч танд хуваалцсан зураг, баримт алга." />;

  return (
    <>
      {images.length > 0 && (
        <Card>
          <h3 className="mb-3 font-extrabold">Рентген зураг</h3>
          <div className="grid grid-cols-3 gap-2" data-testid="xray-grid">
            {images.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOpen(f)}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl bg-white/45 p-2 text-xs hover:bg-white/60"
              >
                <ImageIcon aria-hidden className="h-8 w-8" />
                <span className="w-full truncate text-center">{f.originalName}</span>
                <span className="text-ink-2">{formatDate(f.createdAt)}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
      {pdfs.length > 0 && (
        <Card>
          <h3 className="mb-3 font-extrabold">Баримт (PDF)</h3>
          <ul className="flex flex-col gap-2" data-testid="pdf-list">
            {pdfs.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setOpen(f)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white/45 px-4 py-3 text-left hover:bg-white/60"
                >
                  <FileText aria-hidden className="h-5 w-5 shrink-0" />
                  <span className="flex-1 truncate">{f.originalName}</span>
                  <span className="text-sm text-ink-2">{formatDate(f.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {open && (
        <FileViewer
          file={open}
          getLink={(mode) => read<{ url: string }>(`/me/files/${open.id}/link?mode=${mode}`)}
          canDownload={canChange}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function History() {
  const { data } = usePatient();
  if (data.treatment.history.length === 0) return <Empty text="Дууссан үзлэг алга." />;
  return (
    <>
      {data.treatment.history.map((h) => (
        <Card key={h.visitId}>
          <p className="font-extrabold">
            {formatDate(h.date)} · {h.serviceName}
          </p>
          <p className="text-sm text-ink-2">{h.doctorName}</p>
          {h.advice && (
            <p className="mt-2 rounded-2xl bg-white/45 px-3 py-2 text-sm whitespace-pre-line">
              <span className="font-bold">Эмчийн зөвлөгөө: </span>
              {h.advice}
            </p>
          )}
          {h.teeth.length > 0 && (
            <ul className="mt-2 text-sm">
              {h.teeth.map((t) => (
                <li key={`${t.tooth}-${t.surface}-${t.condition}`}>
                  Шүд {t.tooth}
                  {t.surface ? ` (${t.surface})` : ''}: {t.condition}
                </li>
              ))}
            </ul>
          )}
          <LetterButton visitId={h.visitId} label={`${formatDate(h.date)} · ${h.serviceName}`} />
        </Card>
      ))}
    </>
  );
}
