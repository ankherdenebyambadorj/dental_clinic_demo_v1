import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { ClinicLogo } from '../shell/Glass';

export interface FrameTab<T extends string> {
  tab: T;
  label: string;
  icon: ReactNode;
}

/**
 * The phone frame shared by the patient app (/app) and the doctor app (/doctor), after
 * design/glass/PatientGlass.dc.html: glass chip on top, glass pane, floating tab bar at the bottom.
 */
export function MobileFrame<T extends string>(props: {
  clinic: Clinic;
  /** Small text after the clinic name, e.g. "Эмч". */
  badge?: string;
  tabs: FrameTab<T>[];
  current: T;
  onTab: (tab: T) => void;
  children: ReactNode;
}) {
  const { clinic } = props;
  return (
    <div className="min-h-dvh text-ink">
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 px-3.5 pt-5 pb-3">
          <div className="glass flex h-14 min-w-0 items-center gap-2.5 rounded-[28px] py-1.5 pr-[18px] pl-1.5">
            <ClinicLogo clinic={clinic} size={44} />
            <h1 className="truncate text-base leading-tight font-extrabold" data-testid="clinic-name">
              {clinic.name}
            </h1>
          </div>
          {props.badge && (
            <span className="glass ml-auto flex h-14 shrink-0 items-center rounded-[28px] px-5 text-[13px] font-extrabold">
              {props.badge}
            </span>
          )}
        </header>
        <main className="glass-pane rise mx-2.5 mb-[92px] flex flex-1 flex-col gap-3 rounded-[36px] p-3">
          {props.children}
        </main>
        <nav
          aria-label="Цэс"
          className="glass fixed inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] z-30 mx-auto grid h-[66px] w-[calc(100%-20px)] max-w-[calc(28rem-20px)] gap-0 rounded-[33px] p-1.5"
          style={{ gridTemplateColumns: `repeat(${props.tabs.length}, minmax(0, 1fr))` }}
        >
          {props.tabs.map((t) => (
            <button
              key={t.tab}
              type="button"
              aria-current={props.current === t.tab ? 'page' : undefined}
              onClick={() => props.onTab(t.tab)}
              className={`flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-[26px] text-[10.5px] font-extrabold transition-colors ${props.current === t.tab ? 'bg-ink text-white shadow-[0_10px_22px_-10px_rgb(17_45_78/0.8)]' : 'text-ink hover:bg-white/60'}`}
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
