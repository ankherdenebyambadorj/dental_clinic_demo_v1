import { useEffect, useState } from 'react';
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

/** Clinic name, phone and logo always come from the server settings, never from code. */
export function useClinic(): Clinic {
  const [clinic, setClinic] = useState<Clinic>(FALLBACK);
  useEffect(() => {
    let alive = true;
    api<Clinic>('/public/clinic')
      .then((c) => alive && setClinic(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    document.title = clinic.name;
  }, [clinic.name]);
  return clinic;
}
