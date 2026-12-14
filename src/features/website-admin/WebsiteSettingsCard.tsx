import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import { useToast } from '../shell/toast';
import { Button, Card, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Saved = {
  messengerUrl: string;
  latitude: number | null;
  longitude: number | null;
  googleReviewsEnabled: boolean;
  englishEnabled: boolean;
  clinicNameEn: string;
  clinicAddressEn: string;
};
type Draft = Omit<Saved, 'latitude' | 'longitude'> & { latitude: string; longitude: string };

/** Empty is "no pin"; text that is not a number goes to the server as is, which explains the mistake. */
const num = (v: string): number | string | null => {
  if (v.trim() === '') return null;
  const n = Number(v.trim().replace(',', '.'));
  return Number.isNaN(n) ? v : n;
};

/** Messenger chat, map pin, Google reviews and the English website. The server checks the same rules. */
export function WebsiteSettingsCard() {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<{ settings: Saved }>('/settings', token);
  const [d, setD] = useDraft(data.data?.settings, (s) => ({
    messengerUrl: s.messengerUrl,
    latitude: s.latitude === null ? '' : String(s.latitude),
    longitude: s.longitude === null ? '' : String(s.longitude),
    googleReviewsEnabled: s.googleReviewsEnabled,
    englishEnabled: s.englishEnabled,
    clinicNameEn: s.clinicNameEn,
    clinicAddressEn: s.clinicAddressEn,
  }));
  const [error, setError] = useState<string | null>(null);
  const save = async (draft: Draft) => {
    setError(null);
    try {
      await api('/settings', {
        token,
        method: 'PATCH',
        body: { ...draft, latitude: num(draft.latitude), longitude: num(draft.longitude) },
      });
      toast('Хадгаллаа. Вэбсайт шинэ тохиргоог харуулна.');
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (!d) return null;
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });
  return (
    <Card title="Вэбсайтын тохиргоо" testId="website-settings-card">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Facebook Messenger холбоос (заавал биш)"
          hint="https://m.me/<хуудасны нэр>. Вэбсайтын бүх хуудсанд чатын товч гарна."
        >
          <TextInput
            value={d.messengerUrl}
            onChange={(v) => set({ messengerUrl: v.trim() })}
            inputMode="url"
            placeholder="https://m.me/"
            ariaLabel="Messenger холбоос"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Өргөрөг (latitude)" hint="Google Maps дээр эмнэлгээ дараад хуулна">
            <TextInput
              value={d.latitude}
              onChange={(v) => set({ latitude: v })}
              inputMode="decimal"
              placeholder="47.918"
              ariaLabel="Өргөрөг"
            />
          </Field>
          <Field label="Уртраг (longitude)">
            <TextInput
              value={d.longitude}
              onChange={(v) => set({ longitude: v })}
              inputMode="decimal"
              placeholder="106.917"
              ariaLabel="Уртраг"
            />
          </Field>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <Switch
          label="Google-ийн сэтгэгдлийг вэбсайтад харуулах"
          checked={d.googleReviewsEnabled}
          onChange={(v) => set({ googleReviewsEnabled: v })}
        />
        <p className="muted text-xs">
          Сервер дээр GOOGLE_PLACES_API_KEY, GOOGLE_PLACE_ID тохируулсан үед л ажиллана. Тохируулаагүй бол юу ч
          гарахгүй.
        </p>
        <Switch
          label="Вэбсайтын англи хувилбар (МН / EN товч)"
          checked={d.englishEnabled}
          onChange={(v) => set({ englishEnabled: v })}
        />
      </div>
      {d.englishEnabled && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Эмнэлгийн нэр англиар (заавал биш)">
            <TextInput
              value={d.clinicNameEn}
              onChange={(v) => set({ clinicNameEn: v })}
              maxLength={120}
              ariaLabel="Эмнэлгийн нэр англиар"
            />
          </Field>
          <Field label="Хаяг англиар (заавал биш)">
            <TextInput
              value={d.clinicAddressEn}
              onChange={(v) => set({ clinicAddressEn: v })}
              maxLength={300}
              ariaLabel="Хаяг англиар"
            />
          </Field>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        <Button onClick={() => void save(d)}>Хадгалах</Button>
      </div>
    </Card>
  );
}
