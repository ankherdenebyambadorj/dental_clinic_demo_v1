import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Card, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

/** Optional DICOM X-ray viewer. Off by default: JPG and PNG stay the normal way to add X-rays. */
export function DicomCard() {
  const { token } = useStaff();
  const toast = useToast();
  const settings = useApi<{ settings: { dicomEnabled: boolean } }>('/settings', token);
  const [error, setError] = useState<string | null>(null);
  const set = async (on: boolean) => {
    setError(null);
    try {
      await api('/settings', { token, method: 'PATCH', body: { dicomEnabled: on } });
      toast('Хадгаллаа');
      settings.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Рентген (DICOM)" testId="dicom-card">
      <ErrorText>{settings.error ?? error}</ErrorText>
      {settings.data && (
        <div className="flex flex-col gap-2">
          <Switch
            label="DICOM файл хүлээн авч, харуулах"
            checked={settings.data.settings.dicomEnabled}
            onChange={(v) => void set(v)}
          />
          <p className="muted text-xs">
            Асаавал рентген аппаратын .dcm файлыг "Зураг, баримт" хэсэгт оруулж, тод, контрастыг тохируулан харна.
            Шахалтгүй, саарал өнгийн зураг харагдана; бусад DICOM-ийг татаж аваад тусгай программаар нээнэ. JPG, PNG нь
            үндсэн арга хэвээр.
          </p>
        </div>
      )}
    </Card>
  );
}
