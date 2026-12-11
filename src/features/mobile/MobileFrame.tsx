import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';

export interface FrameTab<T extends string> {
  tab: T;
  label: string;
  icon: ReactNode;
}

/**
 * The phone frame shared by the patient app (/app) and the doctor app (/doctor): gradient
 * background, clinic logo and name on top, the tab bar at the bottom.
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
    <div className="min-h-dvh bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400 text-white">
      <div className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-white/25 blur-3xl" />
      <div className="pointer-events-none fixed -right-16 -bottom-24 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl" />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/20 bg-white/10 px-4 py-3 backdrop-blur-xl">
          {clinic.logoUrl ? (
            <img src={clinic.logoUrl} alt="" className="h-9 w-9 rounded-xl bg-white/80 object-contain p-0.5" />
          ) : (
            <div aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/25 text-xl">
              🦷
            </div>
          )}
          <h1 className="truncate text-lg font-semibold" data-testid="clinic-name">
            {clinic.name}
          </h1>
          {props.badge && (
            <span className="ml-auto shrink-0 rounded-full bg-white/25 px-3 py-0.5 text-xs font-medium">
              {props.badge}
            </span>
          )}
        </header>
        <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-28">{props.children}</main>
        <nav
          aria-label="Цэс"
          className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md justify-around border-t border-white/20 bg-white/15 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
        >
          {props.tabs.map((t) => (
            <button
              key={t.tab}
              type="button"
              aria-current={props.current === t.tab ? 'page' : undefined}
              onClick={() => props.onTab(t.tab)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-xs ${props.current === t.tab ? 'bg-white/25 font-semibold' : 'text-white/85'}`}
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
