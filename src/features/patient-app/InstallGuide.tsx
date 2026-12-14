import { useState } from 'react';
import { Button, Segments, Sheet } from '../mobile/ui';

type Platform = 'android' | 'ios';
const SEEN_KEY = 'app-install-guide-seen';

const STEPS: Record<Platform, { text: string; figure: Figure }[]> = {
  android: [
    { text: 'Chrome-ийн баруун дээд буланд байгаа ⋮ цэсийг дарна.', figure: 'menu-top' },
    { text: '"Апп суулгах" эсвэл "Нүүр дэлгэцэд нэмэх"-ийг сонгоно.', figure: 'list' },
    { text: '"Суулгах" дарна. Апп нүүр дэлгэц дээр гарч ирнэ.', figure: 'icon' },
  ],
  ios: [
    { text: 'Safari-ийн доод хэсэгт байгаа "Хуваалцах" товчийг дарна.', figure: 'share-bottom' },
    { text: 'Доош гүйлгээд "Нүүр дэлгэцэд нэмэх"-ийг сонгоно.', figure: 'list' },
    { text: 'Баруун дээд буланд "Нэмэх" дарна. Апп нүүр дэлгэц дээр гарч ирнэ.', figure: 'icon' },
  ],
};

type Figure = 'menu-top' | 'share-bottom' | 'list' | 'icon';

/** A small phone drawing that marks where to tap. Pure SVG, no image files to load. */
function PhoneFigure({ figure }: { figure: Figure }) {
  const mark = 'fill-accent';
  return (
    <svg viewBox="0 0 80 140" className="h-36 w-20 shrink-0" aria-hidden>
      <rect x="2" y="2" width="76" height="136" rx="14" className="fill-white/60 stroke-ink/40" strokeWidth="2" />
      <rect x="10" y="14" width="60" height="10" rx="5" className="fill-ink/10" />
      {figure === 'menu-top' && (
        <>
          <circle cx="64" cy="19" r="8" className={mark} opacity="0.35" />
          {[15, 19, 23].map((y) => (
            <circle key={y} cx="64" cy={y} r="1.6" className="fill-ink" />
          ))}
        </>
      )}
      {figure === 'share-bottom' && (
        <>
          <rect x="10" y="118" width="60" height="12" rx="6" className="fill-ink/10" />
          <circle cx="40" cy="124" r="9" className={mark} opacity="0.35" />
          <path
            d="M36 126 v-6 h8 v6 M40 117 v7 M37 120 l3 -3 l3 3"
            className="stroke-ink"
            strokeWidth="1.5"
            fill="none"
          />
        </>
      )}
      {figure === 'list' && (
        <>
          {[40, 56, 72, 88].map((y, i) => (
            <rect
              key={y}
              x="10"
              y={y}
              width="60"
              height="11"
              rx="5"
              className={i === 2 ? mark : 'fill-ink/10'}
              opacity={i === 2 ? 0.8 : 1}
            />
          ))}
        </>
      )}
      {figure === 'icon' && (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={12 + (i % 3) * 20}
              y={40 + Math.floor(i / 3) * 22}
              width="14"
              height="14"
              rx="4"
              className={i === 4 ? mark : 'fill-ink/10'}
            />
          ))}
        </>
      )}
    </svg>
  );
}

const guessPlatform = (): Platform => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' : 'android');

/** Install steps with pictures for Android (Chrome) and iPhone (Safari). */
export function InstallGuideSheet({ onClose }: { onClose: () => void }) {
  const [platform, setPlatform] = useState<Platform>(guessPlatform);
  return (
    <Sheet title="Аппаа утсандаа суулгах" onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="install-guide">
        <p className="text-sm text-ink-2">Нүүр дэлгэцээс нэг товшилтоор нээгддэг болно.</p>
        <Segments
          value={platform}
          onChange={setPlatform}
          options={[
            { value: 'android', label: 'Android' },
            { value: 'ios', label: 'iPhone' },
          ]}
        />
        <ol className="flex flex-col gap-3">
          {STEPS[platform].map((s, i) => (
            <li key={s.text} className="flex items-center gap-3 rounded-2xl bg-white/45 p-3">
              <PhoneFigure figure={s.figure} />
              <p>
                <b>{i + 1}.</b> {s.text}
              </p>
            </li>
          ))}
        </ol>
        <Button onClick={onClose}>Ойлголоо</Button>
      </div>
    </Sheet>
  );
}

const installed = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false;

function seen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

/** Shows the guide once, on the first sign-in in a browser tab (never inside the installed app). */
export function useFirstRunGuide(): [boolean, () => void] {
  const [open, setOpen] = useState(() => !installed() && !seen());
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Private mode: the guide may show again next time, which is harmless.
    }
    setOpen(false);
  };
  return [open, close];
}
