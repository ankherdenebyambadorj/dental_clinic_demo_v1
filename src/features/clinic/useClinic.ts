import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';

export interface Clinic {
  name: string;
  phone: string | null;
  address: string;
  logoUrl: string | null;
  siteUrl: string | null;
  branches: { name: string; address: string; phone: string | null; hours: Record<string, [string, string]> }[];
}

const FALLBACK: Clinic = { name: 'Эмнэлэг', phone: null, address: '', logoUrl: null, siteUrl: null, branches: [] };

/** Points the installable app at a manifest named after the clinic. */
function setManifest(name: string): void {
  const start = ['/app', '/doctor', '/book'].find((p) => window.location.pathname.startsWith(p)) ?? '/';
  let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'manifest';
    document.head.appendChild(link);
  }
  link.href = `/manifest.webmanifest?start=${encodeURIComponent(start)}&v=${encodeURIComponent(name)}`;
}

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
  useEffect(() => {
    document.title = clinic.name;
    setManifest(clinic.name);
  }, [clinic.name]);
  /** Shows saved values at once, then asks the server again. */
  const reload = useCallback((fresh?: Partial<Clinic>) => {
    if (fresh) setClinic((c) => ({ ...c, ...fresh }));
    setVersion((v) => v + 1);
  }, []);
  return { clinic, reload };
}
