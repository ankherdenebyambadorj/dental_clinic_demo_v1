import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { comparePair, type PhotoKind } from './beforeAfter';

type Photo = { id: string; mimeType: string; createdAt: string; photoKind: PhotoKind | null };

/**
 * "Вэбсайт": the patient's written consent to show before and after photos on the website
 * (reception or admin records it), and for the admin, publishing the latest pair.
 */
export function SitePhotosButton({ patientId, files }: { patientId: string; files: Photo[] }) {
  const { token, me } = useStaff();
  const toast = useToast();
  const consent = useApi<{ consent: { givenAt: string } | null }>(`/patients/${patientId}/photo-consent`, token);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pair = comparePair(files);
  const given = consent.data?.consent ?? null;

  const run = async (path: string, body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(path, { token, body });
      toast(done, 'ok');
      consent.reload();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    if (!pair) return;
    const ok = await run(
      '/admin/site-results',
      { beforeFileId: pair.before.id, afterFileId: pair.after.id, title },
      'Вэбсайтад нийтэллээ.',
    );
    if (ok) {
      setTitle('');
      setOpen(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Вэбсайт
      </Button>
      {open && (
        <Dialog title="Вэбсайтад харуулах" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3" data-testid="site-photos">
            {given ? (
              <p className="pill pill-ok self-start">Зөвшөөрөл бүртгэсэн: {date(given.givenAt)}</p>
            ) : (
              <p className="note-warn text-sm">
                Өвчтөн "өмнө, дараа" зургаа вэбсайтад харуулахыг бичгээр зөвшөөрсний дараа л нийтэлнэ.
              </p>
            )}
            {given ? (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void run(`/patients/${patientId}/photo-consent/withdraw`, {}, 'Зөвшөөрлийг цуцаллаа. Зураг нуугдлаа.')
                }
              >
                Зөвшөөрөл цуцлах
              </Button>
            ) : (
              <Button
                disabled={busy}
                onClick={() => void run(`/patients/${patientId}/photo-consent`, {}, 'Зөвшөөрлийг бүртгэлээ.')}
              >
                Бичгээр зөвшөөрсөн гэж бүртгэх
              </Button>
            )}
            {me.role === 'admin' && given && (
              <div className="flex flex-col gap-2 border-t border-white/60 pt-3">
                {pair ? (
                  <>
                    <Field label="Гарчиг (өвчтөний нэргүй)">
                      <TextInput value={title} onChange={setTitle} maxLength={80} placeholder="Жишээ: Цайруулалт" />
                    </Field>
                    <Button disabled={busy || title.trim().length < 2} onClick={() => void publish()}>
                      Сүүлийн "өмнө, дараа" зургийг нийтлэх
                    </Button>
                  </>
                ) : (
                  <p className="muted text-sm">"Өмнө" ба "дараа" гэж тэмдэглэсэн зураг алга.</p>
                )}
              </div>
            )}
            {error && <ErrorText>{error}</ErrorText>}
          </div>
        </Dialog>
      )}
    </>
  );
}
