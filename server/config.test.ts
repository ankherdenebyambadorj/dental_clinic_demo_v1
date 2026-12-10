import { describe, expect, it } from 'vitest';
import { ConfigError, DEV_DATABASE_URL, loadConfig } from './config';

const full = {
  SUPABASE_URL: 'https://abc.supabase.co/',
  SUPABASE_ANON_KEY: 'sb_publishable_x',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_y',
  DATABASE_URL: 'postgresql://u:p@aws-0.pooler.supabase.com:5432/postgres',
  ADMIN_EMAIL: 'Owner@Example.com',
};

describe('Тохиргоо', () => {
  it('production-д бүх нууц байвал ачаална', () => {
    const c = loadConfig({ ...full, NODE_ENV: 'production' });
    expect(c.supabase?.url).toBe('https://abc.supabase.co');
    expect(c.adminEmail).toBe('owner@example.com');
  });

  it('production-д дутуу нууцыг нэрлэж, хаана нэмэхийг монголоор хэлнэ', () => {
    const { ADMIN_EMAIL: _a, DATABASE_URL: _d, ...rest } = full;
    void _a;
    void _d;
    expect(() => loadConfig({ ...rest, NODE_ENV: 'production' })).toThrow(
      /ADMIN_EMAIL, DATABASE_URL|DATABASE_URL, ADMIN_EMAIL/,
    );
    expect(() => loadConfig({ ...rest, NODE_ENV: 'production' })).toThrow(/Render/);
  });

  it('хөгжүүлэлтэд дутуу нууцаар зогсохгүй, орон нутгийн сан ашиглана', () => {
    const c = loadConfig({ NODE_ENV: 'development' });
    expect(c.supabase).toBeNull();
    expect(c.databaseUrl).toBe(DEV_DATABASE_URL);
  });

  it('нууц түлхүүрийг нийтийн түлхүүрийн оронд тавьбал татгалзана', () => {
    expect(() => loadConfig({ ...full, SUPABASE_ANON_KEY: 'sb_secret_z' })).toThrow(ConfigError);
  });
});
