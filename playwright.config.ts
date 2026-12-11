import { defineConfig } from '@playwright/test';

// Uses an installed Chrome when CHROME_PATH is set (no browser download needed).
const executablePath = process.env.CHROME_PATH || undefined;
const e2eDatabase = process.env.E2E_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/dental_e2e';

export default defineConfig({
  testDir: 'e2e',
  use: { launchOptions: { executablePath } },
  projects: [
    // Screens only: the API is faked inside each test.
    { name: 'screens', testMatch: 'sign-in.spec.ts', use: { baseURL: 'http://localhost:5174' } },
    // The real server with fake sign-in on a local PostgreSQL filled with fake data.
    { name: 'staff', testMatch: 'staff-*.spec.ts', use: { baseURL: 'http://localhost:5175' } },
  ],
  webServer: [
    {
      command: 'npx vite --port=5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: false,
    },
    {
      command: 'npx tsx e2e/support/prepare-db.ts && npx tsx server/index.ts',
      url: 'http://localhost:5175/api/public/clinic',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        PORT: '5175',
        DATABASE_URL: e2eDatabase,
        ADMIN_EMAIL: 'e2e.admin@example.com',
        SUPABASE_URL: '',
        SUPABASE_ANON_KEY: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
      },
    },
  ],
});
