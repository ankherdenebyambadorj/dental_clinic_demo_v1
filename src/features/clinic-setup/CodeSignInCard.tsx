import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Card, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

/** Patients without Google sign in to /app with a 6-digit code from reception. Off by default. */
export function CodeSignInCard() {
  const { token } = useStaff();
  const toast = useToast();
  const settings = useApi<{ settings: { codeSignInEnabled: boolean } }>('/settings', token);
  const [error, setError] = useState<string | null>(null);
  const set = async (on: boolean) => {
    setError(null);
    try {
      await api('/settings', { token, method: 'PATCH', body: { codeSignInEnabled: on } });
      toast('Хадгаллаа');
      settings.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Өвчтөний апп руу нэвтрэх" testId="code-sign-in-card">
      <ErrorText>{settings.error ?? error}</ErrorText>
      {settings.data && (
        <div className="flex flex-col gap-2">
          <Switch
            label="Ресепшний 6 оронтой кодоор нэвтрэх"
            checked={settings.data.settings.codeSignInEnabled}
            onChange={(v) => void set(v)}
          />
          <p className="muted text-xs">
            Өвчтөн үндсэндээ утасны дугаар, SMS кодоор нэвтэрнэ (SMS асаалттай үед). Энэ нь нөөц арга: ресепшн өвчтөний
            карт дээрээс "Нэвтрэх код (6 орон)" гаргана. Код 15 минут хүчинтэй, нэг удаа ажиллана. Аль ч аргыг асаахаас
            өмнө Supabase дээр Authentication → Sign In / Providers → "Allow anonymous sign-ins"-ийг асаасан байх ёстой.
            SMS болон энэ хоёулаа унтраалттай бол кодоор нэвтэрсэн хүмүүс аппаас гарна.
          </p>
        </div>
      )}
    </Card>
  );
}
