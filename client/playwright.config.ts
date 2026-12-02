import { defineConfig, devices } from '@playwright/test';

/** End-to-end tests run against the real stack: API on :4000 (seeded in-memory data) and the Vite dev server on :5173.
 *  Run `npx playwright install chromium` once, then `npm run test:e2e -w client`. */
export default defineConfig({
  testDir: './e2e', timeout: 60_000, retries: 0,
  use: { baseURL: 'http://localhost:5173', ...devices['Pixel 7'] },
  webServer: [
    { command: 'npm run seed -w server && npm run dev -w server', cwd: '..', url: 'http://localhost:4000/healthz', reuseExistingServer: true, env: { ADMIN_BOOTSTRAP_PHONE: '0911000000', ADMIN_BOOTSTRAP_PASSWORD: 'Admin1234', DEV_DATA_FILE: '' } },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
