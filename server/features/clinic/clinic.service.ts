import { asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { branches } from '../../db/schema';
import type { Clock } from '../../lib/time';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import { getSettings } from '../settings/settings.repository';

export const CLINIC_CACHE_SECONDS = 60;
export const DEFAULT_CLINIC_NAME = 'Эмнэлэг';

export interface PublicClinic {
  name: string;
  phone: string | null;
  address: string;
  logoUrl: string | null;
  siteUrl: string | null;
  branches: { name: string; address: string; phone: string | null; hours: Record<string, [string, string]> }[];
}

async function loadClinic(db: Db, storage: FileStorage): Promise<PublicClinic> {
  const s = await getSettings(db);
  const rows = await db.select().from(branches).where(eq(branches.active, true)).orderBy(asc(branches.name));
  return {
    name: s.clinicName.trim() || DEFAULT_CLINIC_NAME,
    phone: s.clinicPhone || null,
    address: s.clinicAddress,
    logoUrl: s.clinicLogo ? storage.publicUrl(BRANDING_BUCKET, s.clinicLogo) : null,
    siteUrl: s.clinicSiteUrl || null,
    branches: rows.map((b) => ({
      name: b.name,
      address: b.address,
      // The clinic phone is used when the branch has none.
      phone: b.phone || s.clinicPhone || null,
      hours: b.openingHours as Record<string, [string, string]>,
    })),
  };
}

/** Public clinic details, cached for 60 seconds. */
export function createClinicInfo(db: Db, storage: FileStorage, clock: Clock) {
  let cached: { at: number; value: PublicClinic } | null = null;
  return {
    async get(): Promise<PublicClinic> {
      const now = clock.now().getTime();
      if (cached && now - cached.at < CLINIC_CACHE_SECONDS * 1000) return cached.value;
      const value = await loadClinic(db, storage);
      cached = { at: now, value };
      return value;
    },
    invalidate(): void {
      cached = null;
    },
  };
}

const START_PAGES = ['/', '/app', '/doctor', '/book'];

/** The installable app's name and icon come from the clinic settings. */
export function webManifest(clinic: PublicClinic, start: string) {
  const startUrl = START_PAGES.includes(start) ? start : '/';
  return {
    name: clinic.name,
    short_name: clinic.name.slice(0, 12),
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    background_color: '#0e7490',
    theme_color: '#0891b2',
    icons: clinic.logoUrl ? [{ src: clinic.logoUrl, sizes: '512x512', purpose: 'any' }] : [],
  };
}
