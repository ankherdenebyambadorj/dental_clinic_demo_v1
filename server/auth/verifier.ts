import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../config';

/** A Google identity proven by the auth provider. */
export interface VerifiedIdentity {
  userId: string;
  email: string;
  emailVerified: boolean;
  /** Supabase anonymous sign-in: no email, used only with a 6-digit code from reception. */
  anonymous?: boolean;
}

/** The auth provider could not be asked (network, timeout, 5xx). Not the user's fault: retry later. */
export class AuthUnavailableError extends Error {
  constructor(readonly reason: string) {
    super(`auth provider unavailable: ${reason}`);
    this.name = 'AuthUnavailableError';
  }
}

export interface AuthVerifier {
  /** Returns null when the access token is invalid or expired; throws AuthUnavailableError when it cannot tell. */
  verify(accessToken: string): Promise<VerifiedIdentity | null>;
}

/** Default limit for one call to Supabase Auth. The middleware has its own, slightly longer limit. */
export const SUPABASE_FETCH_TIMEOUT_MS = 8_000;

/** fetch that gives up after `ms`, so a silent network never leaves a request open. */
export function fetchWithTimeout(ms: number): typeof fetch {
  return (input, init) => {
    const signals = [AbortSignal.timeout(ms), ...(init?.signal ? [init.signal] : [])];
    return fetch(input, { ...init, signal: AbortSignal.any(signals) });
  };
}

export class SupabaseAuthVerifier implements AuthVerifier {
  private readonly client;

  constructor(config: SupabaseConfig, options: { timeoutMs?: number } = {}) {
    this.client = createClient(config.url, config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchWithTimeout(options.timeoutMs ?? SUPABASE_FETCH_TIMEOUT_MS) },
    });
  }

  async verify(accessToken: string): Promise<VerifiedIdentity | null> {
    let result: Awaited<ReturnType<typeof this.client.auth.getUser>>;
    try {
      result = await this.client.auth.getUser(accessToken);
    } catch (err) {
      throw new AuthUnavailableError(err instanceof Error ? err.name : 'unknown');
    }
    const { data, error } = result;
    if (error) {
      // 4xx: the token is bad or expired. Anything else (network, 5xx): we do not know.
      const status = 'status' in error && typeof error.status === 'number' ? error.status : 0;
      if (status >= 400 && status < 500) return null;
      throw new AuthUnavailableError(`${error.name} status ${status || 'none'}`);
    }
    const user = data.user;
    if (user?.is_anonymous) return { userId: user.id, email: '', emailVerified: false, anonymous: true };
    if (!user?.email) return null;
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
 * The token "dev:<email>" signs in as that verified email; "dev-anon:<uuid>" is an anonymous user.
 */
export class DevAuthVerifier implements AuthVerifier {
  async verify(accessToken: string): Promise<VerifiedIdentity | null> {
    const anon = /^dev-anon:([0-9a-f-]{36})$/.exec(accessToken);
    if (anon) return { userId: anon[1], email: '', emailVerified: false, anonymous: true };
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
