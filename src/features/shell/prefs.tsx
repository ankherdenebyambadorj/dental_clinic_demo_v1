import { createContext, useContext, useState, type ReactNode } from 'react';

/** Per-device look and reminder choices. Business limits live on the server. */
export interface Prefs {
  movingBackground: boolean;
  motion3d: boolean;
  callReminders: boolean;
  /** Minutes before the appointment; null = the clinic default. */
  leadMinutes: 5 | 10 | 15 | 30 | null;
  /** A short sound when a new online request arrives. */
  requestSound: boolean;
}

const DEFAULTS: Prefs = {
  movingBackground: true,
  motion3d: true,
  callReminders: true,
  leadMinutes: null,
  requestSound: true,
};
const KEY = 'staff-prefs';

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

const PrefsContext = createContext<{ prefs: Prefs; set: (p: Partial<Prefs>) => void }>({
  prefs: DEFAULTS,
  set: () => undefined,
});

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load);
  const set = (patch: Partial<Prefs>) =>
    setPrefs((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage can be blocked; the choice then lasts until the page is closed.
      }
      return next;
    });
  return <PrefsContext.Provider value={{ prefs, set }}>{children}</PrefsContext.Provider>;
}

export const usePrefs = () => useContext(PrefsContext);
