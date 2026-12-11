import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../config';

export const BRANDING_BUCKET = 'branding';

export interface FileStorage {
  upload(bucket: string, path: string, data: Uint8Array, contentType: string): Promise<void>;
  /** A link that expires after `seconds`. `downloadName` asks the browser to save the file. */
  signedUrl(bucket: string, path: string, seconds: number, downloadName?: string): Promise<string>;
  /** Public bucket URL, for branding files only (clinic logo, doctor photos). */
  publicUrl(bucket: string, path: string): string;
}

export class SupabaseFileStorage implements FileStorage {
  private readonly client: SupabaseClient;

  constructor(private readonly config: SupabaseConfig) {
    this.client = createClient(config.url, config.secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async upload(bucket: string, path: string, data: Uint8Array, contentType: string): Promise<void> {
    const { error } = await this.client.storage.from(bucket).upload(path, data, { contentType, upsert: false });
    if (error) throw new Error(`storage upload failed: ${error.message}`);
  }

  async signedUrl(bucket: string, path: string, seconds: number, downloadName?: string): Promise<string> {
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUrl(path, seconds, downloadName ? { download: downloadName } : undefined);
    if (error || !data) throw new Error(`storage signed url failed: ${error?.message ?? 'empty'}`);
    return data.signedUrl;
  }

  publicUrl(bucket: string, path: string): string {
    return `${this.config.url}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }
}

/** Tests and local development only. Production always uses Supabase Storage. */
export class FakeFileStorage implements FileStorage {
  readonly objects = new Map<string, { data: Uint8Array; contentType: string }>();

  async upload(bucket: string, path: string, data: Uint8Array, contentType: string): Promise<void> {
    this.objects.set(`${bucket}/${path}`, { data, contentType });
  }

  async signedUrl(bucket: string, path: string, seconds: number, downloadName?: string): Promise<string> {
    const dl = downloadName ? `&download=${encodeURIComponent(downloadName)}` : '';
    return `/fake-storage/${bucket}/${path}?expires_in=${seconds}${dl}`;
  }

  publicUrl(bucket: string, path: string): string {
    return `/fake-storage/${bucket}/${path}`;
  }
}
