import { defineConfig } from '@playwright/test';

// Uses an installed Chrome when CHROME_PATH is set (no browser download needed).
const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:5174',
    launchOptions: { executablePath },
  },
  webServer: {
    command: 'npx vite --port=5174 --strictPort',
    url: 'http://localhost:5174',
    reuseExistingServer: false,
  },
});
