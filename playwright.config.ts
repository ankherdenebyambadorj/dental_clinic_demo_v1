import { defineConfig } from '@playwright/test';
import { E2E_DATABASE_URL } from './e2e/global-setup';

// Uses an installed Chrome when CHROME_PATH is set (no browser download needed).
const executablePath = process.env.CHROME_PATH || undefined;
const PRODUCTION_URL = 'http://localhost:5176';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:5174',
    launchOptions: { executablePath },
  },
  projects: [
    { name: 'screens', testIgnore: ['staff-*.spec.ts', 'crawl.spec.ts'] },
    // The production build (npm run build + the real Express server): every route, link and button.
    { name: 'production', testMatch: 'crawl.spec.ts', use: { baseURL: PRODUCTION_URL } },
    // Staff tests change clinic settings on the shared database, so they run after the others.
    // Real server and database, many screens per test: 60 s, as CI machines are about twice as slow.
    {
      name: 'staff',
      testMatch: 'staff-*.spec.ts',
      testIgnore: 'staff-live*.spec.ts',
      dependencies: ['screens', 'production'],
      timeout: 60_000,
    },
    // Two or three people signed in at once, making changes the others must see. These write
    // announcements, requests, bookings and payments, so they run after the staff tests, not
    // next to tests that count those things.
    { name: 'live', testMatch: 'staff-live*.spec.ts', dependencies: ['staff'], timeout: 60_000 },
  ],
  webServer: [
    // Screens only: the API is faked per test.
    {
      command: 'npx vite --port=5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: false,
    },
    // The real server on a local PostgreSQL with fake data (booking-real, staff-roles).
    {
      command: 'npx tsx server/index.ts',
      url: 'http://localhost:5175/book',
      reuseExistingServer: false,
      env: {
        PORT: '5175',
        DATABASE_URL: E2E_DATABASE_URL,
        NODE_ENV: 'development',
        ADMIN_EMAIL: 'e2e.admin@example.com',
        SUPABASE_URL: '',
        SUPABASE_ANON_KEY: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
      },
    },
    // The production build. Supabase values are fake and unreachable: nobody signs in here.
    {
      command: 'npm run build && node dist/server/index.js',
      url: `${PRODUCTION_URL}/book`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: '5176',
        NODE_ENV: 'production',
        DATABASE_URL: E2E_DATABASE_URL,
        ADMIN_EMAIL: 'e2e.admin@example.com',
        SUPABASE_URL: 'http://127.0.0.1:9',
        SUPABASE_ANON_KEY: 'sb_publishable_e2e_fake',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_e2e_fake',
      },
    },
  ],
});
