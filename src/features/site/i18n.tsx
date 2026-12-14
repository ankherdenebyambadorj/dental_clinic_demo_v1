import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { EN } from './en';

/** Website language. English is off until the admin turns it on in settings. */
export type Lang = 'mn' | 'en';

const KEY = 'site-lang';
const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'mn', setLang: () => undefined });

/** Mongolian text, or its English entry when English is chosen. */
export function translate(lang: Lang, mn: string): string {
  return lang === 'en' ? (EN[mn] ?? mn) : mn;
}

/** Admin-entered content: the English field when English is chosen and it is filled in. */
export function pick(lang: Lang, mn: string, en: string | null | undefined): string {
  return lang === 'en' && en && en.trim() ? en : mn;
}

function stored(): Lang {
  try {
    return window.localStorage.getItem(KEY) === 'en' ? 'en' : 'mn';
  } catch {
    return 'mn';
  }
}

export function LangProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [chosen, setChosen] = useState<Lang>(stored);
  const lang: Lang = enabled ? chosen : 'mn';
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setChosen(l);
    try {
      window.localStorage.setItem(KEY, l);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }, []);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang(): { lang: Lang; setLang: (l: Lang) => void } {
  return useContext(LangContext);
}

/** `t('Монгол текст')`: every key has an entry in en.ts (checked by a unit test). */
export function useT(): (mn: string) => string {
  const { lang } = useContext(LangContext);
  return useCallback((mn: string) => translate(lang, mn), [lang]);
}
