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
  facebookUrl: string | null;
  instagramUrl: string | null;
  /** Step 3F: Messenger button (https://m.me/…), map location and the English website. */
  messengerUrl: string | null;
  location: { lat: number; lng: number } | null;
  englishEnabled: boolean;
  nameEn: string;
  addressEn: string;
  /** Clinic-wide opening hours from settings; empty when the admin has not set them. */
  hours: Record<string, [string, string]>;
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
    facebookUrl: s.facebookUrl || null,
    instagramUrl: s.instagramUrl || null,
    messengerUrl: s.messengerUrl || null,
    location:
      s.latitude !== null && s.longitude !== null ? { lat: Number(s.latitude), lng: Number(s.longitude) } : null,
    englishEnabled: s.englishEnabled,
    nameEn: s.clinicNameEn,
    addressEn: s.clinicAddressEn,
    hours: s.openingHours as Record<string, [string, string]>,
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
