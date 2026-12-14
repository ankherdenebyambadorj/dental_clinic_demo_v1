import { LogOut } from 'lucide-react';
import { useRef, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { MovingBackgroundSwitch } from '../background/MovingBackgroundSwitch';
import { Button, Card, ErrorText, Switch } from '../mobile/ui';
import { useDoctor } from './context';

const DAYS: [string, string][] = [
  ['mon', 'Даваа'],
  ['tue', 'Мягмар'],
  ['wed', 'Лхагва'],
  ['thu', 'Пүрэв'],
  ['fri', 'Баасан'],
  ['sat', 'Бямба'],
  ['sun', 'Ням'],
];
const input =
  'w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink placeholder-ink-3 outline-none focus:border-white disabled:opacity-60';

/** Профайл: photo, name, phone, working hours (set by the admin), settings, log out. */
export function ProfileTab() {
  const { data, change, upload, canChange, reload, offlineCopyEnabled, setOfflineCopyEnabled, signOut } = useDoctor();
  const { profile } = data;
  const photo = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [qualifications, setQualifications] = useState(profile.qualifications);
  const [years, setYears] = useState(profile.experienceYears === null ? '' : String(profile.experienceYears));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (job: () => Promise<unknown>, done: string) => {
    setError(null);
    setNotice(null);
    try {
      await job();
      await reload();
      setNotice(done);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const setPhoto = (file: File | undefined) => {
    if (!file) return;
    void run(() => upload('/me/photo', file), 'Зураг солигдлоо').finally(() => {
      if (photo.current) photo.current.value = '';
    });
  };

  const initial = Array.from(profile.fullName.trim())[0] ?? '?';
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col items-center gap-3 text-center">
        {profile.photoUrl ? (
          <img src={profile.photoUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <div
            aria-hidden
            className="flex h-20 w-20 items-center justify-center rounded-full bg-white/60 text-3xl font-extrabold"
          >
            {initial}
          </div>
        )}
        <input
          ref={photo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          aria-label="Зураг сонгох"
          onChange={(e) => setPhoto(e.target.files?.[0])}
        />
        <Button variant="ghost" disabled={!canChange} onClick={() => photo.current?.click()}>
          Зураг солих
        </Button>
        <p className="text-sm text-ink-2">
          {profile.email}
          {profile.branchName ? ` · ${profile.branchName}` : ''}
        </p>
      </Card>
      <Card>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Нэр
            <input
              className={input}
              value={fullName}
              disabled={!canChange}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Утас
            <input
              className={input}
              inputMode="numeric"
              maxLength={8}
              value={phone}
              disabled={!canChange}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Мэргэшил
            <input
              className={input}
              value={qualifications}
              maxLength={300}
              disabled={!canChange}
              placeholder="Жишээ нь: Ортодонт, гажиг заслын эмч"
              onChange={(e) => setQualifications(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Туршлага (жил)
            <input
              className={input}
              inputMode="numeric"
              maxLength={2}
              value={years}
              disabled={!canChange}
              onChange={(e) => setYears(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <p className="text-xs text-ink-2">Мэргэшил, туршлага вэбсайтын эмчийн картанд автоматаар гарна.</p>
          <ErrorText text={error} />
          {notice && (
            <p role="status" className="text-sm">
              {notice}
            </p>
          )}
          <Button
            disabled={!canChange}
            onClick={() =>
              void run(
                () =>
                  change(
                    '/me/profile',
                    {
                      fullName: fullName.trim(),
                      phone: phone || null,
                      qualifications: qualifications.trim(),
                      experienceYears: years ? Number(years) : null,
                    },
                    'PATCH',
                  ),
                'Хадгаллаа',
              )
            }
          >
            Хадгалах
          </Button>
        </div>
      </Card>
      <Card>
        <h3 className="mb-2 font-extrabold">Ажлын цаг</h3>
        <ul className="flex flex-col gap-1 text-sm" data-testid="work-hours">
          {DAYS.map(([key, label]) => {
            const hours = profile.workHours[key];
            return (
              <li key={key} className="flex justify-between">
                <span>{label}</span>
                <span>{hours ? `${hours[0]}–${hours[1]}` : 'Амарна'}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-ink-2">Ажлын цагийг админ өөрчилнө.</p>
      </Card>
      <Card>
        <h3 className="mb-1 font-extrabold">Тохиргоо</h3>
        <Switch
          label="Интернэтгүй үед харахаар хадгалах"
          checked={offlineCopyEnabled}
          onChange={setOfflineCopyEnabled}
        />
        <MovingBackgroundSwitch />
        <p className="text-xs text-ink-2">
          Зураг, рентген, файл, үзлэгийн тэмдэглэл хэзээ ч төхөөрөмжид хадгалагдахгүй.
        </p>
      </Card>
      <Button variant="ghost" onClick={signOut}>
        <LogOut aria-hidden className="h-4 w-4" />
        Гарах
      </Button>
    </div>
  );
}
