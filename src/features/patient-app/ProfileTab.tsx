import { LogOut, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { InstallGuideSheet } from './InstallGuide';
import { NotificationsCard } from './NotificationsCard';
import { usePatient } from './context';
import { MovingBackgroundSwitch } from '../background/MovingBackgroundSwitch';
import { ReminderSwitch } from './HomeTab';
import { Button, Card, Switch } from '../mobile/ui';

export function ProfileTab() {
  const { data, email, pictureUrl, offlineCopyEnabled, setOfflineCopyEnabled, signOut } = usePatient();
  const [guide, setGuide] = useState(false);
  const initials = Array.from(data.patient.fullName.trim())[0] ?? '?';
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col items-center gap-3 text-center">
        {pictureUrl ? (
          <img src={pictureUrl} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <div
            aria-hidden
            className="flex h-20 w-20 items-center justify-center rounded-full bg-white/60 text-3xl font-extrabold"
          >
            {initials}
          </div>
        )}
        <div>
          <p className="text-xl font-extrabold">{data.patient.fullName}</p>
          <p className="text-ink-2">{data.patient.phone}</p>
        </div>
      </Card>
      <Card>
        <ReminderSwitch />
        <Switch
          label="Интернэтгүй үед харахаар хадгалах"
          checked={offlineCopyEnabled}
          onChange={setOfflineCopyEnabled}
        />
        <MovingBackgroundSwitch />
        <p className="text-xs text-ink-2">Зураг, рентген, файл хэзээ ч төхөөрөмжид хадгалагдахгүй.</p>
      </Card>
      <NotificationsCard />
      <Card>
        <h3 className="text-sm text-ink-2">Google бүртгэл</h3>
        <p className="font-bold">{email ?? '—'}</p>
        {!email && (
          <p className="text-xs text-ink-2" data-testid="code-session-note">
            Та кодоор нэвтэрсэн. Гарсны дараа дахин орохдоо ресепшнээс шинэ код авна.
          </p>
        )}
      </Card>
      <Button variant="ghost" onClick={() => setGuide(true)}>
        <Smartphone aria-hidden className="h-4 w-4" />
        Апп суулгах заавар
      </Button>
      {guide && <InstallGuideSheet onClose={() => setGuide(false)} />}
      <Button variant="ghost" onClick={signOut}>
        <LogOut aria-hidden className="h-4 w-4" />
        Гарах
      </Button>
    </div>
  );
}
