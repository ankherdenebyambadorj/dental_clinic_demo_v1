import { Bell, BellOff, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import { InstallGuideSheet } from './InstallGuide';
import { currentSubscription, isInstalled, isIos, pushSupported, subscribe } from './push';
import { Button, Card, ErrorText, Switch } from '../mobile/ui';

type PushConfig = { enabled: boolean; publicKey: string | null };
type SmsPref = { enabled: boolean; available: boolean };
type PushState = 'loading' | 'off' | 'on' | 'denied' | 'unsupported' | 'install';

const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');

/** SMS opt-out and web push. Each part shows only when the clinic has turned it on. */
export function NotificationsCard() {
  const { read, change, canChange } = usePatient();
  const [sms, setSms] = useState<SmsPref | null>(null);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [checked, setChecked] = useState<PushState>('loading');
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    read<SmsPref>('/me/sms').then(setSms, () => undefined);
    read<PushConfig>('/me/push-config').then(setConfig, () => undefined);
  }, [read]);

  // What the device allows is known at once; only the current subscription needs a check.
  const fixed: PushState | null = !config?.enabled
    ? null
    : isIos() && !isInstalled()
      ? 'install'
      : !pushSupported()
        ? 'unsupported'
        : Notification.permission === 'denied'
          ? 'denied'
          : null;
  useEffect(() => {
    if (!config?.enabled || fixed) return;
    let alive = true;
    currentSubscription().then(
      (sub) => alive && setChecked(sub ? 'on' : 'off'),
      () => alive && setChecked('off'),
    );
    return () => {
      alive = false;
    };
  }, [config, fixed]);
  const push = fixed ?? checked;
  const setPush = setChecked;

  const turnOn = async () => {
    if (!config?.publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const result = await subscribe(config.publicKey);
      if (!result.ok) return setPush('denied');
      await change('/me/push-subscriptions', result.subscription);
      setPush('on');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setError(null);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await change('/me/push-subscriptions/remove', { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setPush('off');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const setSmsOn = async (on: boolean) => {
    setError(null);
    try {
      const r = await change<{ enabled: boolean }>('/me/sms', { enabled: on }, 'PATCH');
      setSms((s) => (s ? { ...s, enabled: r.enabled } : s));
    } catch (err) {
      setError(message(err));
    }
  };

  const showSms = sms?.available === true;
  if (!showSms && !config?.enabled) return null;
  return (
    <Card>
      <div className="flex flex-col gap-2" data-testid="notifications">
        <h3 className="font-extrabold">Мэдэгдэл</h3>
        {showSms && (
          <Switch
            label="Өмнөх өдөр нь SMS сануулга авах"
            checked={sms.enabled}
            disabled={!canChange}
            onChange={setSmsOn}
          />
        )}
        {config?.enabled && (
          <div className="flex flex-col gap-2" data-testid="push" data-state={push}>
            {push === 'install' && (
              <>
                <p className="text-sm">
                  iPhone дээр мэдэгдэл авахын тулд эхлээд аппыг нүүр дэлгэцэд суулгаад, суулгасан аппаас нээнэ үү.
                </p>
                <Button variant="ghost" onClick={() => setGuide(true)}>
                  <Smartphone aria-hidden className="h-4 w-4" />
                  Апп суулгах заавар
                </Button>
              </>
            )}
            {push === 'unsupported' && (
              <p className="text-sm text-ink-2">
                Энэ хөтөч мэдэгдэл дэмжихгүй. Аппыг суулгаад эсвэл Chrome-оор нээнэ үү.
              </p>
            )}
            {push === 'denied' && (
              <p className="text-sm text-ink-2">
                Мэдэгдлийг хориглосон байна. Утасныхаа тохиргооноос энэ аппын мэдэгдлийг зөвшөөрнө үү.
              </p>
            )}
            {push === 'off' && (
              <>
                <p className="text-sm text-ink-2">Цаг ойртоход утсанд тань мэдэгдэл ирнэ.</p>
                <Button onClick={() => void turnOn()} disabled={busy || !canChange}>
                  <Bell aria-hidden className="h-4 w-4" />
                  Мэдэгдэл авах
                </Button>
              </>
            )}
            {push === 'on' && (
              <>
                <p className="text-sm font-bold">Цаг ойртоход мэдэгдэл ирнэ.</p>
                <Button variant="ghost" onClick={() => void turnOff()} disabled={busy || !canChange}>
                  <BellOff aria-hidden className="h-4 w-4" />
                  Мэдэгдэл унтраах
                </Button>
              </>
            )}
          </div>
        )}
        <ErrorText text={error} />
      </div>
      {guide && <InstallGuideSheet onClose={() => setGuide(false)} />}
    </Card>
  );
}
