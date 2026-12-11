import { useCallback, useEffect, useState } from 'react';

/** "/app/treatment" -> "treatment"; the first tab for the area root or an unknown name. */
export function tabFromPath<T extends string>(base: string, tabs: readonly T[], pathname: string): T {
  const name = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\//, '').split('/')[0] : '';
  return tabs.includes(name as T) ? (name as T) : tabs[0];
}

/** The open tab, kept in the address (/app/<tab>, /doctor/<tab>) so Back and reload work. */
export function useTabRoute<T extends string>(base: string, tabs: readonly T[]): [T, (tab: T) => void] {
  const [tab, setTab] = useState<T>(() => tabFromPath(base, tabs, window.location.pathname));

  useEffect(() => {
    const onPop = () => setTab(tabFromPath(base, tabs, window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [base, tabs]);

  const go = useCallback(
    (next: T) => {
      setTab(next);
      const path = next === tabs[0] ? base : `${base}/${next}`;
      if (window.location.pathname !== path) window.history.pushState(null, '', path);
      window.scrollTo(0, 0);
    },
    [base, tabs],
  );
  return [tab, go];
}
