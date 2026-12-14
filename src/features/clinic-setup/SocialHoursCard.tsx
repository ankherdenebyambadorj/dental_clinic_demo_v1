import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import type { WeekHours } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { WeekHoursEditor } from './WeekHoursEditor';

type Social = { facebookUrl: string; instagramUrl: string; googleReviewUrl: string; openingHours: WeekHours };

/** Facebook, Instagram and clinic opening hours. The public website reads the same values. */
export function SocialHoursCard() {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<{ settings: Social }>('/settings', token);
  const [d, setD] = useDraft(data.data?.settings, (s) => ({
    facebookUrl: s.facebookUrl,
    instagramUrl: s.instagramUrl,
    googleReviewUrl: s.googleReviewUrl,
    openingHours: s.openingHours,
  }));
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!d) return;
    setError(null);
    try {
      await api('/settings', { token, method: 'PATCH', body: d });
      toast('Хадгаллаа. Вэб сайт шинэ мэдээллийг харуулна.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (!d) return null;
  return (
    <Card title="Сошиал хаяг, ажлын цаг" testId="social-hours-card">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Facebook (заавал биш)" hint="https://-ээр эхэлнэ">
          <TextInput
            value={d.facebookUrl}
            onChange={(v) => setD({ ...d, facebookUrl: v.trim() })}
            inputMode="url"
            placeholder="https://"
            ariaLabel="Facebook хаяг"
          />
        </Field>
        <Field label="Instagram (заавал биш)" hint="https://-ээр эхэлнэ">
          <TextInput
            value={d.instagramUrl}
            onChange={(v) => setD({ ...d, instagramUrl: v.trim() })}
            inputMode="url"
            placeholder="https://"
            ariaLabel="Instagram хаяг"
          />
        </Field>
        <Field
          label="Google review холбоос (заавал биш)"
          hint="4-5 од өгсөн өвчтөнд аппад харагдана. Google Business Profile → Ask for reviews-ээс хуулна."
        >
          <TextInput
            value={d.googleReviewUrl}
            onChange={(v) => setD({ ...d, googleReviewUrl: v.trim() })}
            inputMode="url"
            placeholder="https://g.page/r/…/review"
            ariaLabel="Google review холбоос"
          />
        </Field>
      </div>
      <p className="muted mt-4 mb-2 text-sm">Эмнэлгийн ажлын цаг (хоосон бол салбарын цагийг харуулна)</p>
      <WeekHoursEditor value={d.openingHours} onChange={(openingHours) => setD({ ...d, openingHours })} />
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Card>
  );
}
