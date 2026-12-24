import { useState } from 'react';
import { Icon } from '../site/Icons';
import { usePatient } from './context';
import { FamilyCard } from './FamilyCard';
import { ReminderSwitch } from './HomeTab';
import { InstallGuideSheet } from './InstallGuide';
import { NotificationsCard } from './NotificationsCard';
import { Button, Card, Switch } from './ui';

/**
 * Design page 15 (29, 44): "Миний профайл". Name and phone come from the clinic's records and are
 * changed by reception, so they are shown, not edited here.
 */
export function ProfileTab() {
  const { data, email, pictureUrl, offlineCopyEnabled, setOfflineCopyEnabled, signOut } = usePatient();
  const [guide, setGuide] = useState(false);
  return (
    <>
      <h1 className="s-h2" style={{ margin: 0 }}>
        Миний профайл
      </h1>
      <Card>
        <div className="s-row" style={{ gap: 16 }}>
          {pictureUrl ? (
            <img src={pictureUrl} alt="" referrerPolicy="no-referrer" className="s-avatar s-avatar-lg" />
          ) : (
            <span className="s-avatar s-avatar-lg" aria-hidden>
              <Icon name="user" size={30} />
            </span>
          )}
          <div>
            <p className="s-h3">{data.patient.fullName}</p>
            <p className="s-small s-mu">Нэр, утсыг ресепшн шинэчилнэ.</p>
          </div>
        </div>
        <div className="s-grid s-g2" style={{ marginTop: 18 }}>
          <label className="s-label">
            Овог нэр
            <input className="s-field" value={data.patient.fullName} readOnly />
          </label>
          <label className="s-label">
            Утасны дугаар
            <span className="s-phone-field">
              <span aria-hidden>+976</span>
              <input className="s-field" value={data.patient.phone ?? ''} readOnly />
            </span>
          </label>
          <label className="s-label">
            Google бүртгэл
            <input className="s-field" value={email ?? '—'} readOnly />
          </label>
        </div>
        {!email && (
          <p className="s-tiny s-mu" style={{ marginTop: 10 }} data-testid="code-session-note">
            Та кодоор нэвтэрсэн. Гарсны дараа дахин орохдоо утсандаа шинэ код авна.
          </p>
        )}
      </Card>
      <div id="notifications" style={{ display: 'grid', gap: 16, scrollMarginTop: 110 }}>
        <NotificationsCard />
      </div>
      <Card>
        <h2 className="s-h3">Тохиргоо</h2>
        <ReminderSwitch />
        <Switch
          label="Интернэтгүй үед харахаар хадгалах"
          checked={offlineCopyEnabled}
          onChange={setOfflineCopyEnabled}
        />
        <p className="s-tiny s-mu">Зураг, рентген, файл хэзээ ч төхөөрөмжид хадгалагдахгүй.</p>
      </Card>
      <FamilyCard />
      <div className="s-between" style={{ alignItems: 'center' }}>
        <Button variant="ghost" onClick={signOut}>
          <Icon name="out" size={18} />
          Гарах
        </Button>
        <Button variant="ghost" onClick={() => setGuide(true)}>
          Апп суулгах заавар
        </Button>
      </div>
      {guide && <InstallGuideSheet onClose={() => setGuide(false)} />}
    </>
  );
}
