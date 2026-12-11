import { Camera, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { FileViewer } from '../mobile/FileViewer';
import { Button, Card, Empty, ErrorText, Switch } from '../mobile/ui';
import { useDoctor } from './context';
import type { FileItem } from './types';
import { useLive } from './useLive';

/**
 * Photos and files of one patient. A new file is hidden from the patient until
 * "Өвчтөнд харуулах" is switched on. Files are never kept on the device.
 */
export function PhotosPanel({ patientId }: { patientId: string }) {
  const { upload, change, read, canChange } = useDoctor();
  const files = useLive<{ files: FileItem[] }>(`/patients/${patientId}/files`);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<FileItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const send = async (input: HTMLInputElement | null) => {
    const file = input?.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      await upload(`/patients/${patientId}/files`, file);
      setNotice('Нэмлээ. Өвчтөнд харагдахгүй.');
      files.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      if (input) input.value = '';
    }
  };

  const share = async (f: FileItem, shared: boolean) => {
    setError(null);
    try {
      await change(`/files/${f.id}/share`, { shared }, 'PATCH');
      files.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card>
      <div className="mb-3 flex gap-2">
        <input
          ref={camera}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          className="hidden"
          aria-label="Камераар авах"
          onChange={(e) => void send(e.currentTarget)}
        />
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          className="hidden"
          aria-label="Файл сонгох"
          onChange={(e) => void send(e.currentTarget)}
        />
        <Button className="flex-1" disabled={!canChange} onClick={() => camera.current?.click()}>
          <Camera aria-hidden className="h-4 w-4" />
          Камер
        </Button>
        <Button variant="ghost" className="flex-1" disabled={!canChange} onClick={() => picker.current?.click()}>
          <FileUp aria-hidden className="h-4 w-4" />
          Файл
        </Button>
      </div>
      <p className="mb-2 text-xs text-white/75">JPG, PNG эсвэл PDF, 20MB хүртэл.</p>
      <ErrorText text={files.error ?? error} />
      {notice && (
        <p role="status" className="mb-2 text-sm">
          {notice}
        </p>
      )}
      {files.data?.files.length === 0 && <Empty text="Зураг, файл алга." />}
      <ul className="flex flex-col gap-2" data-testid="file-list">
        {files.data?.files.map((f) => (
          <li key={f.id} className="rounded-2xl bg-white/10 px-3 py-2">
            <button type="button" className="w-full text-left hover:underline" onClick={() => setOpen(f)}>
              <span className="block truncate font-medium">{f.originalName || 'Файл'}</span>
              <span className="text-xs text-white/80">{dateTime(f.createdAt)}</span>
            </button>
            <Switch
              label="Өвчтөнд харуулах"
              checked={f.sharedWithPatient}
              disabled={!canChange}
              onChange={(on) => void share(f, on)}
            />
          </li>
        ))}
      </ul>
      {open && (
        <FileViewer
          file={open}
          getLink={(mode) => read<{ url: string }>(`/files/${open.id}/link?mode=${mode}`)}
          canDownload={canChange}
          onClose={() => setOpen(null)}
        />
      )}
    </Card>
  );
}
