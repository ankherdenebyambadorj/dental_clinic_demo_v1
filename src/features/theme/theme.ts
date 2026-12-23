import { useSyncExternalStore } from 'react';
import type { Area } from '../../lib/area';

/**
 * Site theme for the public website, /book and the patient app (/app). Staff pages and the
 * doctor app stay light. index.html applies a saved dark choice before the first paint, with the
 * same key and the same paths; this module keeps it in step afterwards.
 */
export type SiteTheme = 'light' | 'dark';
export const THEME_KEY = 'site-theme';

export function themedArea(area: Area): boolean {
  return area === 'site' || area === 'booking' || area === 'patient';
}

/** The saved choice; light when nothing (or something unknown) is saved or storage is blocked. */
export function savedTheme(storage: Pick<Storage, 'getItem'> | null): SiteTheme {
  try {
    return storage?.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Sets or clears html[data-theme]; areas without themes are always light. */
export function applyTheme(root: HTMLElement, area: Area, theme: SiteTheme): void {
  if (themedArea(area) && theme === 'dark') root.dataset.theme = 'dark';
  else delete root.dataset.theme;
}

const listeners = new Set<() => void>();
/** localStorage, or null where the browser blocks it (some embedded frames, strict privacy modes). */
export function siteStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
const storage = siteStorage;

export function setSiteTheme(theme: SiteTheme): void {
  try {
    storage()?.setItem(THEME_KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  current = theme;
  if (typeof document !== 'undefined') applyTheme(document.documentElement, 'site', theme);
  for (const l of listeners) l();
}

let current: SiteTheme = savedTheme(storage());

export function useSiteTheme(): SiteTheme {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => current,
  );
}
