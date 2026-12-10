export const REQUIRED_SECRETS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'DATABASE_URL',
  'ADMIN_EMAIL',
] as const;

export interface SupabaseConfig {
  url: string;
  /** Publishable key (sb_publishable_...). Safe to send to the browser. */
  publishableKey: string;
  /** Secret key (sb_secret_...). Server only. */
  secretKey: string;
}

export interface AppConfig {
  production: boolean;
  port: number;
  databaseUrl: string;
  /** Null in development when any Supabase secret is missing: fakes are used instead. */
  supabase: SupabaseConfig | null;
  adminEmail: string | null;
}

export const DEV_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/dental_dev';

const WHERE_TO_ADD =
  'Render.com → таны Web Service → Environment → "Add Environment Variable" хэсэгт нэмээд дахин deploy хийнэ үү. ' +
  'Түлхүүрүүд: Supabase → Project Settings → API Keys; DATABASE_URL: Supabase → Connect → Session pooler.';

export class ConfigError extends Error {}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const production = env.NODE_ENV === 'production';
  const value = (name: string) => env[name]?.trim() || '';
  const missing = REQUIRED_SECRETS.filter((name) => !value(name));

  if (production && missing.length > 0) {
    throw new ConfigError(`Дараах нууц тохиргоо дутуу байна: ${missing.join(', ')}. ${WHERE_TO_ADD}`);
  }
  checkKeyKinds(value('SUPABASE_ANON_KEY'), value('SUPABASE_SERVICE_ROLE_KEY'));
  if (!production && missing.length > 0) {
    console.warn(`[config] development: missing ${missing.join(', ')}; using local fallbacks.`);
  }

  const hasSupabase = Boolean(
    value('SUPABASE_URL') && value('SUPABASE_ANON_KEY') && value('SUPABASE_SERVICE_ROLE_KEY'),
  );
  return {
    production,
    port: Number(value('PORT')) || 3000,
    databaseUrl: value('DATABASE_URL') || DEV_DATABASE_URL,
    supabase: hasSupabase
      ? {
          url: value('SUPABASE_URL').replace(/\/+$/, ''),
          publishableKey: value('SUPABASE_ANON_KEY'),
          secretKey: value('SUPABASE_SERVICE_ROLE_KEY'),
        }
      : null,
    adminEmail: value('ADMIN_EMAIL').toLowerCase() || null,
  };
}

/** The secret key must never reach the browser, so a swapped pair is refused. */
function checkKeyKinds(publishable: string, secret: string): void {
  if (publishable.startsWith('sb_secret_')) {
    throw new ConfigError(
      'SUPABASE_ANON_KEY-д нууц түлхүүр (sb_secret_...) байна. Тэнд sb_publishable_... түлхүүрийг тавина уу.',
    );
  }
  if (secret.startsWith('sb_publishable_')) {
    throw new ConfigError(
      'SUPABASE_SERVICE_ROLE_KEY-д нийтийн түлхүүр (sb_publishable_...) байна. Тэнд sb_secret_... түлхүүрийг тавина уу.',
    );
  }
}
