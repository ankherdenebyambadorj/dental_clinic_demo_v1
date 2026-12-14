import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Card, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

type Keys = { qpay: 'fake' | 'qpay' | 'missing' };

const KEY_NOTE: Record<Keys['qpay'], string> = {
  qpay: 'QPay-н түлхүүр тохируулагдсан. Асаавал нэхэмжлэх дээр QR гарч, өвчтөн аппаас төлж болно.',
  fake: 'Туршилтын горим: QPay-н түлхүүр тохируулаагүй тул хуурамч QPay ажиллана, бодит мөнгө орохгүй.',
  missing:
    'QPay-н түлхүүр алга. Серверийн орчинд QPAY_USERNAME, QPAY_PASSWORD, QPAY_INVOICE_CODE-г нэмээд дахин эхлүүлнэ үү.',
};

/** Optional paid services. Each is off by default; keys live in the server environment only. */
export function ExternalServicesCard() {
  const { token } = useStaff();
  const toast = useToast();
  const settings = useApi<{ settings: { qpayEnabled: boolean } }>('/settings', token);
  const keys = useApi<Keys>('/admin/integrations', token);
  const [error, setError] = useState<string | null>(null);
  const qpayOn = settings.data?.settings.qpayEnabled === true;
  const set = async (patch: Record<string, boolean>) => {
    setError(null);
    try {
      await api('/settings', { token, method: 'PATCH', body: patch });
      toast('Хадгаллаа');
      settings.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Гадны үйлчилгээ" testId="external-services">
      <ErrorText>{settings.error ?? keys.error ?? error}</ErrorText>
      <Switch label="QPay төлбөр" checked={qpayOn} onChange={(v) => void set({ qpayEnabled: v })} />
      {keys.data && <p className="muted text-xs">{KEY_NOTE[keys.data.qpay] ?? ''}</p>}
    </Card>
  );
}
