import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../config';

/** A Google identity proven by the auth provider. */
export interface VerifiedIdentity {
  userId: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthVerifier {
  /** Returns null when the access token is invalid or expired. */
  verify(accessToken: string): Promise<VerifiedIdentity | null>;
}

export class SupabaseAuthVerifier implements AuthVerifier {
  private readonly client;

  constructor(config: SupabaseConfig) {
    this.client = createClient(config.url, config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async verify(accessToken: string): Promise<VerifiedIdentity | null> {
    const { data, error } = await this.client.auth.getUser(accessToken);
    const user = data.user;
    if (error || !user?.email) return null;
    const viaGoogle = user.app_metadata?.provider === 'google' || user.identities?.some((i) => i.provider === 'google');
    return {
      userId: user.id,
      email: user.email.toLowerCase(),
      emailVerified: Boolean(viaGoogle && user.email_confirmed_at),
    };
  }
}

/** Tests register tokens explicitly. */
export class FakeAuthVerifier implements AuthVerifier {
  private readonly tokens = new Map<string, VerifiedIdentity>();

  add(token: string, identity: VerifiedIdentity): void {
    this.tokens.set(token, identity);
  }

  async verify(accessToken: string): Promise<VerifiedIdentity | null> {
    return this.tokens.get(accessToken) ?? null;
  }
}

/**
 * Development only, used when Supabase secrets are missing outside production.
 * The token "dev:<email>" signs in as that verified email.
 */
export class DevAuthVerifier implements AuthVerifier {
  async verify(accessToken: string): Promise<VerifiedIdentity | null> {
    const match = /^dev:(.+@.+)$/.exec(accessToken);
    if (!match) return null;
    const email = match[1].toLowerCase();
    return { userId: uuidFromText(email), email, emailVerified: true };
  }
}

function uuidFromText(text: string): string {
  const h = createHash('sha256').update(text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
