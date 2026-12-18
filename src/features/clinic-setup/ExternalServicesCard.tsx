import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Card, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';
import { RemindersSetup, type ReminderSettings } from './RemindersSetup';

type Kind = 'fake' | 'missing' | 'real';
type Keys = { qpay: 'fake' | 'qpay' | 'missing'; sms: 'fake' | 'http' | 'missing'; push: 'fake' | 'vapid' | 'missing' };
type Settings = ReminderSettings & { qpayEnabled: boolean };

const kind = (k: string): Kind => (k === 'fake' || k === 'missing' ? k : 'real');

const NOTES: Record<'qpay' | 'sms' | 'push', Record<Kind, string>> = {
  qpay: {
    real: 'QPay-н түлхүүр тохируулагдсан. Асаавал нэхэмжлэх дээр QR гарч, өвчтөн аппаас төлж болно.',
    fake: 'Туршилтын горим: QPay-н түлхүүр тохируулаагүй тул хуурамч QPay ажиллана, бодит мөнгө орохгүй.',
    missing:
      'QPay-н түлхүүр алга. Серверийн орчинд QPAY_USERNAME, QPAY_PASSWORD, QPAY_INVOICE_CODE-г нэмээд дахин эхлүүлнэ үү.',
  },
  sms: {
    real: 'SMS үйлчилгээний түлхүүр тохируулагдсан. Асаавал цагийн өмнөх өдөр SMS илгээнэ.',
    fake: 'Туршилтын горим: SMS-ийн түлхүүр тохируулаагүй тул SMS бодитоор илгээгдэхгүй, зөвхөн бүртгэлд тоологдоно.',
    missing: 'SMS-ийн түлхүүр алга. Серверийн орчинд SMS_API_URL, SMS_API_KEY-г нэмээд дахин эхлүүлнэ үү.',
  },
  push: {
    real: 'Аппын мэдэгдлийн түлхүүр тохируулагдсан.',
    fake: 'Туршилтын горим: VAPID түлхүүр тохируулаагүй тул мэдэгдэл бодитоор илгээгдэхгүй.',
    missing:
      'Аппын мэдэгдлийн түлхүүр алга. Серверийн орчинд VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT-г нэмнэ үү.',
  },
};

/** Optional paid services. Each is off by default; keys live in the server environment only. */
export function ExternalServicesCard() {
  const { token } = useStaff();
  const toast = useToast();
  const settings = useApi<{ settings: Settings }>('/settings', token);
  const keys = useApi<Keys>('/admin/integrations', token);
  const [error, setError] = useState<string | null>(null);
  const s = settings.data?.settings;
  const save = async (patch: Partial<Settings>) => {
    setError(null);
    try {
      await api('/settings', { token, method: 'PATCH', body: patch });
      toast('Хадгаллаа');
      settings.reload();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  };
  const note = (name: 'qpay' | 'sms' | 'push') =>
    keys.data && <p className="muted text-xs">{NOTES[name][kind(keys.data[name])]}</p>;
  return (
    <Card title="Гадны үйлчилгээ" testId="external-services">
      <ErrorText>{settings.error ?? keys.error ?? error}</ErrorText>
      {s && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Switch label="QPay төлбөр" checked={s.qpayEnabled} onChange={(v) => void save({ qpayEnabled: v })} />
            {note('qpay')}
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="SMS сануулга" checked={s.smsEnabled} onChange={(v) => void save({ smsEnabled: v })} />
            {note('sms')}
            <p className="muted text-xs" data-testid="sms-sign-in-note">
              SMS асаалттай үед өвчтөн аппад утасны дугаар, нэг удаагийн SMS кодоор нэвтэрнэ (код бүр SMS зардалд
              тооцогдоно).
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Switch
              label="Аппын мэдэгдэл (/app)"
              checked={s.pushEnabled}
              onChange={(v) => void save({ pushEnabled: v })}
            />
            {note('push')}
          </div>
          {(s.smsEnabled || s.pushEnabled) && <RemindersSetup settings={s} save={save} />}
        </div>
      )}
    </Card>
  );
}
