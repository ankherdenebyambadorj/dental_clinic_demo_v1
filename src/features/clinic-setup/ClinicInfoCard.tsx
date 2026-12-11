import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import { useToast } from '../shell/toast';
import { Button, Card, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type ClinicInfo = { name: string; phone: string; address: string; siteUrl: string; logoUrl: string | null };

const MAX_LOGO = 1024 * 1024;

/** Name, reception phone, address, website and logo. The server checks the same rules. */
export function ClinicInfoCard() {
  const { token, reloadClinic } = useStaff();
  const toast = useToast();
  const data = useApi<{ clinic: ClinicInfo }>('/admin/clinic', token);
  const [d, setD] = useDraft(data.data?.clinic, (c) => c);
  const [logo, setLogo] = useState<{ file: File; preview: string } | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      if (logo) URL.revokeObjectURL(logo.preview);
    },
    [logo],
  );

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (input.current) input.current.value = '';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Зөвхөн PNG, JPG эсвэл WebP зураг сонгоно уу.');
      return;
    }
    if (file.size > MAX_LOGO) {
      setError('Зураг 1MB-аас ихгүй байна. Жижиг зураг сонгоно уу.');
      return;
    }
    setError(null);
    setRemoveLogo(false);
    setLogo({ file, preview: URL.createObjectURL(file) });
  };

  const save = async () => {
    if (!d) return;
    setError(null);
    setBusy(true);
    try {
      const body = { name: d.name, phone: d.phone, address: d.address, siteUrl: d.siteUrl };
      let saved = (await api<{ clinic: ClinicInfo }>('/admin/clinic', { token, method: 'PUT', body })).clinic;
      if (logo) {
        const form = new FormData();
        form.append('file', logo.file);
        saved = (await api<{ clinic: ClinicInfo }>('/admin/clinic/logo', { token, formData: form })).clinic;
      } else if (removeLogo) {
        saved = (await api<{ clinic: ClinicInfo }>('/admin/clinic/logo/remove', { token, method: 'POST' })).clinic;
      }
      setLogo(null);
      setRemoveLogo(false);
      setD(saved);
      reloadClinic({
        name: saved.name,
        phone: saved.phone,
        address: saved.address,
        siteUrl: saved.siteUrl,
        logoUrl: saved.logoUrl,
      });
      toast('Хадгаллаа');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (!d) return null;
  const shown = logo?.preview ?? (removeLogo ? null : d.logoUrl);
  return (
    <Card title="Эмнэлгийн мэдээлэл" testId="clinic-info-card">
      <div className="mb-4 flex items-center gap-4">
        <span
          className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-white/80 text-4xl"
          data-testid="logo-preview"
        >
          {shown ? (
            <img src={shown} alt="Лого" className="h-full w-full object-contain" />
          ) : (
            <span aria-hidden>🦷</span>
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Лого сонгох"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <Button size="sm" variant="ghost" onClick={() => input.current?.click()}>
            Лого сонгох
          </Button>
          {shown && (
            <Button size="sm" variant="ghost" onClick={() => (setLogo(null), setRemoveLogo(true))}>
              Лого устгах
            </Button>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Эмнэлгийн нэр" hint="2-60 тэмдэгт">
          <TextInput
            value={d.name}
            onChange={(name) => setD({ ...d, name })}
            maxLength={60}
            ariaLabel="Эмнэлгийн нэр"
          />
        </Field>
        <Field label="Ресепшний утас" hint="8 оронтой">
          <TextInput
            value={d.phone}
            onChange={(v) => setD({ ...d, phone: v.replace(/\D/g, '') })}
            maxLength={8}
            inputMode="numeric"
            ariaLabel="Ресепшний утас"
          />
        </Field>
        <Field label="Хаяг (заавал биш)">
          <TextInput value={d.address} onChange={(address) => setD({ ...d, address })} ariaLabel="Хаяг" />
        </Field>
        <Field label="Вэб сайт (заавал биш)" hint="https://-ээр эхэлнэ">
          <TextInput
            value={d.siteUrl}
            onChange={(siteUrl) => setD({ ...d, siteUrl: siteUrl.trim() })}
            inputMode="url"
            placeholder="https://"
            ariaLabel="Вэб сайт"
          />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        <Button disabled={busy} onClick={() => void save()}>
          Хадгалах
        </Button>
      </div>
    </Card>
  );
}
