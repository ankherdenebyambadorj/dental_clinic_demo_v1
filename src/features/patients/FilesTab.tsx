import { useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Select, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';
import { DicomView } from '../mobile/DicomView';
import { DICOM_ACCEPT } from '../mobile/dicom';
import { KIND_OPTIONS, type PhotoKind } from './beforeAfter';
import { CompareButton } from './CompareButton';
import { QrUploadDialog } from './QrUploadDialog';
import { SitePhotosButton } from './SitePhotosButton';

type FileItem = {
  id: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  sharedWithPatient: boolean;
  createdAt: string;
  visitId: string | null;
  photoKind: PhotoKind | null;
};
export type VisitOption = { id: string; label: string };
type Opened = FileItem & { url: string };

/** "Зураг, баримт": upload, preview, download, and "show to patient" for doctor and admin. New files are hidden. */
export function FilesTab({ patientId, visits }: { patientId: string; visits: VisitOption[] }) {
  const { token, me } = useStaff();
  const toast = useToast();
  const files = useApi<{ files: FileItem[]; dicomEnabled?: boolean }>(`/patients/${patientId}/files`, token);
  const dicom = files.data?.dicomEnabled === true;
  const kinds = dicom ? 'JPG, PNG, PDF, DICOM' : 'JPG, PNG, PDF';
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ file: FileItem; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visitId, setVisitId] = useState('');
  const [openedAll, setOpenedAll] = useState<{ label: string; files: Opened[] } | null>(null);
  const canShare = me.role !== 'reception';

  const [qrOpen, setQrOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const upload = async (list: File[]) => {
    if (!list.length) return;
    setError(null);
    try {
      for (const file of list) {
        const form = new FormData();
        form.append('file', file);
        if (visitId) form.append('visitId', visitId);
        await api(`/patients/${patientId}/files`, { token, formData: form });
      }
      toast(list.length > 1 ? `${list.length} файл нэмлээ. Өвчтөнд харагдахгүй.` : 'Файл нэмлээ. Өвчтөнд харагдахгүй.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      files.reload();
      if (input.current) input.current.value = '';
    }
  };

  const open = async (file: FileItem, mode: 'view' | 'download') => {
    try {
      const { url } = await api<{ url: string }>(`/files/${file.id}/link?mode=${mode}`, { token });
      if (mode === 'view') setPreview({ file, url });
      else window.open(url, '_blank', 'noopener');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const openAll = async (visit: VisitOption) => {
    try {
      const res = await api<{ files: Opened[] }>(`/visits/${visit.id}/files/open`, { token });
      setOpenedAll({ label: visit.label, files: res.files });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const share = async (file: FileItem, shared: boolean) => {
    try {
      await api(`/files/${file.id}/share`, { token, method: 'PATCH', body: { shared } });
      toast(shared ? 'Өвчтөнд харуулна' : 'Өвчтөнөөс нууллаа');
      files.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const setKind = async (file: FileItem, kind: string) => {
    try {
      await api(`/files/${file.id}/kind`, { token, method: 'PATCH', body: { kind: kind || null } });
      files.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <Card
      testId="patient-files"
      title="Зураг, баримт"
      actions={
        <>
          {visits.length > 0 && (
            <Select
              ariaLabel="Файлыг үзлэгт холбох"
              value={visitId}
              onChange={setVisitId}
              options={[{ value: '', label: 'Үзлэггүй' }, ...visits.map((v) => ({ value: v.id, label: v.label }))]}
            />
          )}
          <input
            ref={input}
            type="file"
            accept={`image/jpeg,image/png,application/pdf${dicom ? DICOM_ACCEPT : ''}`}
            className="hidden"
            aria-label="Файл сонгох"
            multiple
            onChange={(e) => void upload(Array.from(e.target.files ?? []))}
          />
          <Button size="sm" onClick={() => input.current?.click()}>
            Файл нэмэх
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setQrOpen(true)}>
            Утаснаас (QR)
          </Button>
          <CompareButton files={files.data?.files ?? []} />
          {me.role !== 'doctor' && <SitePhotosButton patientId={patientId} files={files.data?.files ?? []} />}
        </>
      }
    >
      <div
        data-testid="drop-zone"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        className={`mb-3 rounded-2xl border-2 border-dashed p-4 text-center text-sm transition-colors ${
          dragging ? 'border-accent bg-white/60' : 'border-ink/20'
        }`}
      >
        Файлаа энд чирч оруулна уу ({kinds}, 20MB хүртэл)
      </div>
      <ErrorText>{error ?? files.error}</ErrorText>
      <VisitGroups files={files.data?.files ?? []} visits={visits} onOpenAll={(v) => void openAll(v)} />
      {files.data?.files.length === 0 && <Empty>Файл алга. {kinds} (20MB хүртэл) нэмнэ үү.</Empty>}
      <ul className="flex flex-col gap-2">
        {files.data?.files.map((f) => (
          <li
            key={f.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3"
            data-testid="file-row"
          >
            <span className="flex-1 text-sm">
              {f.mimeType === 'application/pdf' ? '📄' : f.mimeType === 'application/dicom' ? '🩻' : '🖼️'}{' '}
              {f.originalName || 'Файл'} · {dateTime(f.createdAt)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => void open(f, 'view')}>
              Харах
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void open(f, 'download')}>
              Татах
            </Button>
            {canShare && f.mimeType.startsWith('image/') && (
              <Select
                ariaLabel="Өмнө эсвэл дараа"
                value={f.photoKind ?? ''}
                onChange={(v) => void setKind(f, v)}
                options={KIND_OPTIONS}
              />
            )}
            {canShare ? (
              <Switch label="Өвчтөнд харуулах" checked={f.sharedWithPatient} onChange={(v) => void share(f, v)} />
            ) : (
              <span className="text-xs">{f.sharedWithPatient ? 'Өвчтөнд харагдана' : 'Нууц'}</span>
            )}
          </li>
        ))}
      </ul>
      {openedAll && (
        <Dialog title={`${openedAll.label}: бүх файл`} onClose={() => setOpenedAll(null)} wide>
          <div className="flex flex-col gap-4" data-testid="visit-files">
            {openedAll.files.map((f) =>
              f.mimeType === 'application/dicom' ? (
                <DicomView key={f.id} url={f.url} />
              ) : f.mimeType === 'application/pdf' ? (
                <iframe
                  key={f.id}
                  title={f.originalName || 'Файл'}
                  src={f.url}
                  className="h-[60dvh] w-full rounded-2xl bg-white"
                />
              ) : (
                <img key={f.id} src={f.url} alt={f.originalName} className="w-full rounded-2xl object-contain" />
              ),
            )}
          </div>
        </Dialog>
      )}
      {qrOpen && (
        <QrUploadDialog
          patientId={patientId}
          visitId={visitId}
          onClose={() => {
            setQrOpen(false);
            files.reload();
          }}
        />
      )}
      {preview && (
        <Dialog title={preview.file.originalName || 'Файл'} onClose={() => setPreview(null)} wide>
          {preview.file.mimeType === 'application/dicom' ? (
            <DicomView url={preview.url} />
          ) : preview.file.mimeType === 'application/pdf' ? (
            <iframe title="Файл" src={preview.url} className="h-[70dvh] w-full rounded-2xl bg-white" />
          ) : (
            <img
              src={preview.url}
              alt={preview.file.originalName}
              className="max-h-[70dvh] w-full rounded-2xl object-contain"
            />
          )}
        </Dialog>
      )}
    </Card>
  );
}

/** One "Бүгдийг нээх" button per visit that has files. */
function VisitGroups(props: { files: FileItem[]; visits: VisitOption[]; onOpenAll: (v: VisitOption) => void }) {
  const groups = props.visits
    .map((v) => ({ visit: v, count: props.files.filter((f) => f.visitId === v.id).length }))
    .filter((g) => g.count > 0);
  if (groups.length === 0) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-2">
      {groups.map(({ visit, count }) => (
        <li key={visit.id} className="flex items-center gap-2 rounded-2xl bg-white/40 px-3 py-2 text-sm">
          <span>
            {visit.label} · {count} файл
          </span>
          <Button size="sm" variant="ghost" onClick={() => props.onOpenAll(visit)}>
            Бүгдийг нээх
          </Button>
        </li>
      ))}
    </ul>
  );
}
