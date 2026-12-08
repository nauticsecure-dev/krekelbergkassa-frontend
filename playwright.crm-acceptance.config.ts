import { defineConfig, devices } from '@playwright/test';
import { join } from 'node:path';

const runtime = process.env.PORTAL_LIVE_RUNTIME;
const baseURL = process.env.FRONTEND_URL;
if (!runtime || !baseURL || process.env.CRM_ACCEPTANCE !== '1' || new URL(baseURL).hostname !== '127.0.0.1') {
  throw new Error('Run node scripts/test-customer-portal-live.mjs --crm-acceptance');
}
export default defineConfig({
  testDir: './tests/browser', testMatch: 'crm-acceptance-live.spec.ts', timeout: 1800_000,
  expect: { timeout: 45_000 }, workers: 1, retries: 0,
  outputDir: join(runtime, 'test-results'),
  reporter: [['list'], ['json', { outputFile: join(runtime, 'playwright.json') }]],
  use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, baseURL,
    actionTimeout: 45_000, navigationTimeout: 90_000,
    serviceWorkers: 'block', video: { mode: 'on', size: { width: 1280, height: 800 } },
    launchOptions: { slowMo: 120 }, screenshot: 'only-on-failure', trace: 'off' },
});
