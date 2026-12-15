import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { api } from '../../lib/api';

export interface Clinic {
  name: string;
  phone: string | null;
  address: string;
  logoUrl: string | null;
  siteUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  /** Clinic-wide opening hours from settings; empty means "use the branch hours". */
  hours: Record<string, [string, string]>;
  branches: { name: string; address: string; phone: string | null; hours: Record<string, [string, string]> }[];
  /** Facebook Messenger link (https://m.me/…) for the chat button on the website. */
  messengerUrl: string | null;
  /** Map pin for the Contact page; null until the admin enters it. */
  location: { lat: number; lng: number } | null;
  /** The website's МН / EN switch; off by default. */
  englishEnabled: boolean;
  nameEn: string;
  addressEn: string;
}

const FALLBACK: Clinic = {
  name: 'Эмнэлэг',
  phone: null,
  address: '',
  logoUrl: null,
  siteUrl: null,
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [],
  messengerUrl: null,
  location: null,
  englishEnabled: false,
  nameEn: '',
  addressEn: '',
};

/** Clinic name, phone and logo always come from the server settings, never from code. */
export function useClinic(): { clinic: Clinic; reload: (fresh?: Partial<Clinic>) => void } {
  const [clinic, setClinic] = useState<Clinic>(FALLBACK);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    api<Clinic>(`/public/clinic${version ? `?v=${version}` : ''}`)
      .then((c) => alive && setClinic(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [version]);
  // A layout effect runs before the pages' own effects, so a page (a blog article) can set its own title.
  useLayoutEffect(() => {
    document.title = clinic.name;
  }, [clinic.name]);
  /** Shows saved values at once, then asks the server again. */
  const reload = useCallback((fresh?: Partial<Clinic>) => {
    if (fresh) setClinic((c) => ({ ...c, ...fresh }));
    setVersion((v) => v + 1);
  }, []);
  return { clinic, reload };
}
