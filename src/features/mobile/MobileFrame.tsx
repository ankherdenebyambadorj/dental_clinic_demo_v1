import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { ClinicLogo } from '../shell/Glass';

export interface FrameTab<T extends string> {
  tab: T;
  label: string;
  icon: ReactNode;
}

/**
 * The phone frame shared by the patient app (/app) and the doctor app (/doctor), after the 2-A phone
 * screens (docs/design/v2/): white top bar with the clinic and the open tab, cards, white tab bar below.
 */
export function MobileFrame<T extends string>(props: {
  clinic: Clinic;
  /** Small text after the clinic name, e.g. "Эмч". */
  badge?: string;
  tabs: FrameTab<T>[];
  current: T;
  onTab: (tab: T) => void;
  /** At the right of the top bar, e.g. the patient app's sun/moon switch. */
  headerEnd?: ReactNode;
  children: ReactNode;
}) {
  const { clinic } = props;
  return (
    <div className="min-h-dvh text-ink">
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col">
        <header className="sticky top-0 z-30 px-2.5 pt-3 pb-2">
          <div className="glass flex h-16 min-w-0 items-center gap-3 rounded-[22px] px-3">
            <ClinicLogo clinic={clinic} size={40} />
            <div className="flex min-w-0 flex-1 flex-col">
              <h1 className="truncate text-[15px] leading-tight font-extrabold" data-testid="clinic-name">
                {clinic.name}
              </h1>
              <span className="muted truncate text-xs">{props.tabs.find((t) => t.tab === props.current)?.label}</span>
            </div>
            {props.badge && <span className="pill pill-info shrink-0 text-accent-2">{props.badge}</span>}
            {props.headerEnd}
          </div>
        </header>
        <main className="glass-pane rise mx-2.5 mb-[92px] flex flex-1 flex-col gap-3 pt-1">{props.children}</main>
        <nav
          aria-label="Цэс"
          className="glass fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 mx-auto grid h-[68px] w-[calc(100%-20px)] max-w-[calc(28rem-20px)] gap-0 rounded-[24px] p-1.5"
          style={{ gridTemplateColumns: `repeat(${props.tabs.length}, minmax(0, 1fr))` }}
        >
          {props.tabs.map((t) => (
            <button
              key={t.tab}
              type="button"
              aria-current={props.current === t.tab ? 'page' : undefined}
              onClick={() => props.onTab(t.tab)}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10.5px] font-extrabold transition-colors ${props.current === t.tab ? 'nav-on bg-[#e3eefd] text-accent-2' : 'text-ink-2 hover:bg-tint'}`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
