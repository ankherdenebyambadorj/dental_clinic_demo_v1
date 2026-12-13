import { createClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../config';
import { fetchWithTimeout, SUPABASE_FETCH_TIMEOUT_MS } from './verifier';

/**
 * Ends or restores every sign-in session of one auth user.
 * The server already refuses an inactive staff member on every request; this also
 * logs them out at the auth provider so their refresh token stops working.
 */
export interface SessionRevoker {
  revoke(authUserId: string): Promise<void>;
  restore(authUserId: string): Promise<void>;
}

/** About 100 years: Supabase has no "forever", and a ban also signs the user out everywhere. */
const BAN_DURATION = '876000h';

export class SupabaseSessionRevoker implements SessionRevoker {
  private readonly client;

  constructor(config: SupabaseConfig) {
    this.client = createClient(config.url, config.secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchWithTimeout(SUPABASE_FETCH_TIMEOUT_MS) },
    });
  }

  async revoke(authUserId: string): Promise<void> {
    const { error } = await this.client.auth.admin.updateUserById(authUserId, { ban_duration: BAN_DURATION });
    if (error) throw new Error(`session revoke failed: ${error.name}`);
  }

  async restore(authUserId: string): Promise<void> {
    const { error } = await this.client.auth.admin.updateUserById(authUserId, { ban_duration: 'none' });
    if (error) throw new Error(`session restore failed: ${error.name}`);
  }
}

/** In-memory revoker for tests and for development without Supabase secrets. */
export class FakeSessionRevoker implements SessionRevoker {
  readonly revoked = new Set<string>();
  /** When true, the next call throws once (to test the failure path). */
  failNext = false;

  private check(): void {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('fake revoker failure');
    }
  }

  async revoke(authUserId: string): Promise<void> {
    this.check();
    this.revoked.add(authUserId);
  }

  async restore(authUserId: string): Promise<void> {
    this.check();
    this.revoked.delete(authUserId);
  }
}
