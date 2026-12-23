import { useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { time } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { Clinic } from '../clinic/useClinic';
import { ClinicHeader, GlassButton, GlassPage } from '../shell/Glass';

/** The QR code on the computer opens /staff/upload/<token> on the same staff member's phone. */
export const uploadTokenOf = (path: string): string | null =>
  /^\/staff\/upload\/([A-Za-z0-9_-]{43})$/.exec(path)?.[1] ?? null;

/** Phone page: take or pick photos and they go straight into the patient's files (hidden from the patient). */
export function PhoneUpload({ clinic, token, link }: { clinic: Clinic; token: string; link: string }) {
  const info = useApi<{ patientName: string; expiresAt: string }>(`/upload-links/${link}`, token);
  const input = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append('file', file);
        await api(`/upload-links/${link}/files`, { token, formData: form });
        setSent((n) => n + 1);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <GlassPage>
      <div className="flex flex-col gap-5" data-testid="phone-upload">
        <ClinicHeader clinic={clinic} />
        {info.error && (
          <p role="alert" className="note-bad text-sm">
            {info.error}
          </p>
        )}
        {info.data && (
          <>
            <div className="text-center">
              <p className="text-sm text-ink-2">Зураг нэмэх өвчтөн</p>
              <p className="text-xl font-extrabold">{info.data.patientName}</p>
              <p className="text-xs text-ink-2">Холбоос {time(info.data.expiresAt)} хүртэл ажиллана</p>
            </div>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              multiple
              className="hidden"
              aria-label="Зураг сонгох"
              onChange={(e) => void send(e.target.files)}
            />
            <GlassButton onClick={() => input.current?.click()}>
              {busy ? 'Илгээж байна…' : 'Зураг авах / сонгох'}
            </GlassButton>
            {sent > 0 && (
              <p role="status" className="text-center font-bold">
                {sent} зураг өвчтөний картад нэмэгдлээ. Өвчтөнд харагдахгүй.
              </p>
            )}
            {error && (
              <p role="alert" className="note-bad text-sm">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </GlassPage>
  );
}
