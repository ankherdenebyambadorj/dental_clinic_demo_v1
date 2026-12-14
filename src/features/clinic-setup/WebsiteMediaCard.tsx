import { useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Image = { id: string; thumbUrl: string; caption: string };
type Result = { id: string; title: string; beforeUrl: string; afterUrl: string };
type Media = { gallery: Image[]; app: Image[]; results: Result[]; limits: { gallery: number; app: number } };
type Kind = 'gallery' | 'app';

const KIND_TITLE: Record<Kind, string> = { gallery: 'Галерей', app: 'Аппын дэлгэцийн зураг' };

/**
 * "Вэбсайт": the clinic's own photos for the gallery and the app section, and the before and after
 * pairs that are shown (published from a patient's record, only with consent). The server resizes.
 */
export function WebsiteMediaCard() {
  const { token } = useStaff();
  const toast = useToast();
  const media = useApi<Media>('/admin/site-media', token);
  const [removing, setRemoving] = useState<Result | null>(null);

  const removeImage = async (img: Image) => {
    try {
      await api(`/admin/site-images/${img.id}/remove`, { token, body: {} });
      media.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const d = media.data;
  return (
    <Card title="Вэбсайтын зураг" testId="website-media">
      {media.error && <ErrorText>{media.error}</ErrorText>}
      {d && (
        <div className="flex flex-col gap-6">
          {(['gallery', 'app'] as const).map((kind) => (
            <ImageGroup
              key={kind}
              kind={kind}
              images={d[kind]}
              limit={d.limits[kind]}
              onChanged={media.reload}
              onRemove={(img) => void removeImage(img)}
            />
          ))}
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Үр дүн (өмнө, дараа)</h3>
            <p className="muted text-sm">
              Өвчтөний карт → "Зураг, баримт" → "Вэбсайт"-аас нийтэлнэ. Зөвхөн бичгээр зөвшөөрсөн өвчтөнийх харагдана.
            </p>
            {d.results.length === 0 && <p className="text-sm">Нийтэлсэн үр дүн алга.</p>}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {d.results.map((r) => (
                <li key={r.id} className="glass-item flex flex-col gap-2 rounded-2xl p-2" data-testid="site-result">
                  <div className="grid grid-cols-2 gap-1">
                    <img src={r.beforeUrl} alt={`${r.title}: өмнө`} className="aspect-square rounded-xl object-cover" />
                    <img src={r.afterUrl} alt={`${r.title}: дараа`} className="aspect-square rounded-xl object-cover" />
                  </div>
                  <span className="text-sm font-bold">{r.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(r)}>
                    Нуух
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {removing && (
        <RemoveResultDialog
          result={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null);
            media.reload();
          }}
        />
      )}
    </Card>
  );
}

function ImageGroup(props: {
  kind: Kind;
  images: Image[];
  limit: number;
  onChanged: () => void;
  onRemove: (img: Image) => void;
}) {
  const { token } = useStaff();
  const input = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('caption', caption);
      form.append('file', file);
      await api(`/admin/site-images?kind=${props.kind}`, { token, formData: form });
      setCaption('');
      props.onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const full = props.images.length >= props.limit;
  return (
    <section className="flex flex-col gap-2" data-testid={`site-images-${props.kind}`}>
      <h3 className="font-bold">
        {KIND_TITLE[props.kind]} ({props.images.length}/{props.limit})
      </h3>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {props.images.map((img) => (
          <li key={img.id} className="flex flex-col gap-1">
            <img
              src={img.thumbUrl}
              alt={img.caption || KIND_TITLE[props.kind]}
              className="aspect-square w-full rounded-xl object-cover"
              loading="lazy"
            />
            <Button size="sm" variant="ghost" onClick={() => props.onRemove(img)}>
              Хасах
            </Button>
          </li>
        ))}
      </ul>
      {!full && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Field label="Тайлбар (заавал биш)">
              <TextInput value={caption} onChange={setCaption} maxLength={80} />
            </Field>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label={`${KIND_TITLE[props.kind]} сонгох`}
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <Button disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Оруулж байна…' : 'Зураг нэмэх'}
          </Button>
        </div>
      )}
      <p className="muted text-xs">8MB хүртэл JPG, PNG, WebP. Сервер жижигрүүлж, хурдан ачаалагдах хувилбар гаргана.</p>
      {error && <ErrorText>{error}</ErrorText>}
    </section>
  );
}

function RemoveResultDialog(props: { result: Result; onClose: () => void; onDone: () => void }) {
  const { token } = useStaff();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    try {
      await api(`/admin/site-results/${props.result.id}/remove`, { token, body: { reason } });
      props.onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title="Үр дүнг нуух" onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Шалтгаан">
          <TextInput value={reason} onChange={setReason} maxLength={300} />
        </Field>
        {error && <ErrorText>{error}</ErrorText>}
        <Button variant="danger" disabled={reason.trim().length < 2} onClick={() => void submit()}>
          Нуух
        </Button>
      </div>
    </Dialog>
  );
}
