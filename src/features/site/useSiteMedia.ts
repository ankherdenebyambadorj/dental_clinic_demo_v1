import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

export interface SiteImage {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  caption: string;
}
export interface SiteResult {
  id: string;
  title: string;
  beforeUrl: string;
  afterUrl: string;
}
export interface SiteMedia {
  gallery: SiteImage[];
  app: SiteImage[];
  results: SiteResult[];
}

const EMPTY: SiteMedia = { gallery: [], app: [], results: [] };

/** Photos the admin uploaded. Until they load (or if they fail) the sample pictures show. */
export function useSiteMedia(): SiteMedia {
  const [media, setMedia] = useState<SiteMedia>(EMPTY);
  useEffect(() => {
    let alive = true;
    api<SiteMedia>('/public/site-media')
      // Only a well-formed answer replaces the samples.
      .then((m) => alive && Array.isArray(m?.gallery) && setMedia(m))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return media;
}

/** Each doctor's nearest free time (UTC instant) by doctor id. */
export function useDoctorNearest(): Map<string, string> {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let alive = true;
    api<{ items: { doctorId: string; startsAt: string }[] }>('/public/doctor-nearest')
      .then((r) => alive && Array.isArray(r?.items) && setMap(new Map(r.items.map((i) => [i.doctorId, i.startsAt]))))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return map;
}
