import { LogOut } from 'lucide-react';
import { usePatient } from './context';
import { ReminderSwitch } from './HomeTab';
import { Button, Card, Switch } from '../mobile/ui';

export function ProfileTab() {
  const { data, email, pictureUrl, offlineCopyEnabled, setOfflineCopyEnabled, signOut } = usePatient();
  const initials = Array.from(data.patient.fullName.trim())[0] ?? '?';
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col items-center gap-3 text-center">
        {pictureUrl ? (
          <img src={pictureUrl} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <div
            aria-hidden
            className="flex h-20 w-20 items-center justify-center rounded-full bg-white/25 text-3xl font-semibold"
          >
            {initials}
          </div>
        )}
        <div>
          <p className="text-xl font-semibold">{data.patient.fullName}</p>
          <p className="text-white/80">{data.patient.phone}</p>
        </div>
      </Card>
      <Card>
        <ReminderSwitch />
        <Switch
          label="Интернэтгүй үед харахаар хадгалах"
          checked={offlineCopyEnabled}
          onChange={setOfflineCopyEnabled}
        />
        <p className="text-xs text-white/70">Зураг, рентген, файл хэзээ ч төхөөрөмжид хадгалагдахгүй.</p>
      </Card>
      <Card>
        <h3 className="text-sm text-white/80">Google бүртгэл</h3>
        <p className="font-medium">{email ?? '—'}</p>
      </Card>
      <Button variant="ghost" onClick={signOut}>
        <LogOut aria-hidden className="h-4 w-4" />
        Гарах
      </Button>
    </div>
  );
}
