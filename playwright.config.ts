import { defineConfig } from '@playwright/test';
import { E2E_DATABASE_URL } from './e2e/global-setup';

// Uses an installed Chrome when CHROME_PATH is set (no browser download needed).
const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:5174',
    launchOptions: { executablePath },
  },
  projects: [
    { name: 'screens', testIgnore: 'staff-*.spec.ts' },
    // Staff tests change clinic settings on the shared database, so they run after the others.
    { name: 'staff', testMatch: 'staff-*.spec.ts', dependencies: ['screens'] },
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
  ],
});
