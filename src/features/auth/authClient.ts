import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { api } from '../../lib/api';
import { redirectUrl } from './frame';

export interface AuthClient {
  getToken(): Promise<string | null>;
  signInWithGoogle(): Promise<void>;
  /** A device without Google (Supabase anonymous sign-in), used with a 6-digit code from reception. */
  signInAnonymously(): Promise<void>;
  signOut(): Promise<void>;
  onChange(listener: () => void): () => void;
  /** The Google account shown on profile screens. */
  getUser(): Promise<{ email: string; pictureUrl: string | null } | null>;
}

type AuthConfig = { mode: 'supabase'; supabaseUrl: string; publishableKey: string } | { mode: 'dev' };

class SupabaseAuthClient implements AuthClient {
  private readonly client: SupabaseClient;

  constructor(url: string, publishableKey: string) {
    this.client = createClient(url, publishableKey, {
      auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
    });
  }

  async getToken(): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async signInWithGoogle(): Promise<void> {
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl() },
    });
    if (error) throw error;
  }

  async signInAnonymously(): Promise<void> {
    const { error } = await this.client.auth.signInAnonymously();
    if (error) throw error;
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  onChange(listener: () => void): () => void {
    const { data } = this.client.auth.onAuthStateChange(() => listener());
    return () => data.subscription.unsubscribe();
  }

  async getUser() {
    const { data } = await this.client.auth.getSession();
    const user = data.session?.user;
    if (!user?.email) return null;
    const picture: unknown = user.user_metadata?.avatar_url ?? user.user_metadata?.picture;
    return { email: user.email, pictureUrl: typeof picture === 'string' ? picture : null };
  }
}

/** Development without Supabase secrets: the server accepts "dev:<email>" and "dev-anon:<uuid>". */
class DevAuthClient implements AuthClient {
  private readonly key = 'dev-auth-email';
  private readonly anonKey = 'dev-auth-anon';
  private readonly listeners = new Set<() => void>();

  async getToken(): Promise<string | null> {
    const email = localStorage.getItem(this.key);
    if (email) return `dev:${email}`;
    const anon = localStorage.getItem(this.anonKey);
    return anon ? `dev-anon:${anon}` : null;
  }

  async signInAnonymously(): Promise<void> {
    localStorage.setItem(this.anonKey, crypto.randomUUID());
    this.listeners.forEach((l) => l());
  }

  async signInWithGoogle(): Promise<void> {
    const email = window.prompt('Хөгжүүлэлтийн горим: нэвтрэх и-мэйл');
    if (!email) return;
    localStorage.setItem(this.key, email.trim().toLowerCase());
    this.listeners.forEach((l) => l());
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(this.key);
    localStorage.removeItem(this.anonKey);
    this.listeners.forEach((l) => l());
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async getUser() {
    const email = localStorage.getItem(this.key);
    return email ? { email, pictureUrl: null } : null;
  }
}

let instance: Promise<AuthClient> | null = null;

export function getAuthClient(): Promise<AuthClient> {
  instance ??= api<AuthConfig>('/public/auth-config').then(
    (c) => (c.mode === 'supabase' ? new SupabaseAuthClient(c.supabaseUrl, c.publishableKey) : new DevAuthClient()),
    (err: unknown) => {
      // Do not keep a failed start forever: the next attempt asks again.
      instance = null;
      throw err;
    },
  );
  return instance;
}
