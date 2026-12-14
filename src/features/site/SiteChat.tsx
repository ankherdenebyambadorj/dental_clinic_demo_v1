import { useEffect, useState } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { useLang, useT } from './i18n';
import { BOOK_URL, clinicHours, isOpenAt } from './pages';

/** True while the clinic is open by its weekly hours; checked again every minute. */
function useOpenNow(clinic: Clinic): boolean {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return isOpenAt(clinicHours(clinic), now);
}

/**
 * Facebook Messenger chat on every page (an m.me link from settings). Outside opening hours the
 * booking link sits next to it, since a reply may only come the next working day.
 */
export function MessengerButton({ clinic, sticky }: { clinic: Clinic; sticky: boolean }) {
  const t = useT();
  const open = useOpenNow(clinic);
  if (!clinic.messengerUrl) return null;
  return (
    <div className={sticky ? 'gi-chat gi-chat-up' : 'gi-chat'} data-testid="messenger" data-open={open ? 'yes' : 'no'}>
      {!open && (
        <div className="gi-chat-closed">
          <span>{t('Одоо ажлын бус цаг.')}</span>
          <a href={BOOK_URL} className="gi-chat-book">
            {t('Цаг захиалах')}
          </a>
        </div>
      )}
      <a
        href={clinic.messengerUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="gi-chat-btn"
        aria-label={t('Messenger-ээр бичих')}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2.5C6.6 2.5 2.5 6.4 2.5 11.5c0 2.8 1.3 5.2 3.4 6.8v3.2l3.1-1.7c.9.2 1.9.4 3 .4 5.4 0 9.5-3.9 9.5-8.9S17.4 2.5 12 2.5zm1 11.9-2.4-2.6-4.7 2.6 5.2-5.5 2.5 2.6 4.6-2.6-5.2 5.5z"
          />
        </svg>
        <span className="gi-chat-label">{t('Messenger-ээр бичих')}</span>
      </a>
    </div>
  );
}

/** МН / EN switch; shown only when the admin turned English on. */
export function LangSwitch({ clinic }: { clinic: Clinic }) {
  const { lang, setLang } = useLang();
  if (!clinic.englishEnabled) return null;
  return (
    <div className="gi-lang" role="group" aria-label="Хэл / Language">
      {(['mn', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          className={lang === l ? 'gi-lang-on' : undefined}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
        >
          {l === 'mn' ? 'МН' : 'EN'}
        </button>
      ))}
    </div>
  );
}
