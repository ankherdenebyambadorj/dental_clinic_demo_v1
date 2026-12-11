import { useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

type FileItem = {
  id: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  sharedWithPatient: boolean;
  createdAt: string;
};

/** "Зураг, баримт": upload, preview, download, and "show to patient" for doctor and admin. New files are hidden. */
export function FilesTab({ patientId }: { patientId: string }) {
  const { token, me } = useStaff();
  const toast = useToast();
  const files = useApi<{ files: FileItem[] }>(`/patients/${patientId}/files`, token);
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ file: FileItem; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canShare = me.role !== 'reception';

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const form = new FormData();
    form.append('file', file);
    try {
      await api(`/patients/${patientId}/files`, { token, formData: form });
      toast('Файл нэмлээ. Өвчтөнд харагдахгүй.');
      files.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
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

  const share = async (file: FileItem, shared: boolean) => {
    try {
      await api(`/files/${file.id}/share`, { token, method: 'PATCH', body: { shared } });
      toast(shared ? 'Өвчтөнд харуулна' : 'Өвчтөнөөс нууллаа');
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
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="hidden"
            aria-label="Файл сонгох"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <Button size="sm" onClick={() => input.current?.click()}>
            Файл нэмэх
          </Button>
        </>
      }
    >
      <ErrorText>{error ?? files.error}</ErrorText>
      {files.data?.files.length === 0 && <Empty>Файл алга. JPG, PNG эсвэл PDF (20MB хүртэл) нэмнэ үү.</Empty>}
      <ul className="flex flex-col gap-2">
        {files.data?.files.map((f) => (
          <li
            key={f.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3"
            data-testid="file-row"
          >
            <span className="flex-1 text-sm">
              {f.mimeType === 'application/pdf' ? '📄' : '🖼️'} {f.originalName || 'Файл'} · {dateTime(f.createdAt)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => void open(f, 'view')}>
              Харах
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void open(f, 'download')}>
              Татах
            </Button>
            {canShare ? (
              <Switch label="Өвчтөнд харуулах" checked={f.sharedWithPatient} onChange={(v) => void share(f, v)} />
            ) : (
              <span className="text-xs">{f.sharedWithPatient ? 'Өвчтөнд харагдана' : 'Нууц'}</span>
            )}
          </li>
        ))}
      </ul>
      {preview && (
        <Dialog title={preview.file.originalName || 'Файл'} onClose={() => setPreview(null)} wide>
          {preview.file.mimeType === 'application/pdf' ? (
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
