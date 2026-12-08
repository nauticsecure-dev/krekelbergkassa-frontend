import { defineConfig } from '@playwright/test';

if (!process.env.SERVICES_ACCEPTANCE_ORIGIN || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.SERVICES_ACCEPTANCE_ORIGIN)) throw new Error('An isolated local acceptance server is required');
export default defineConfig({
  testDir: './tests/browser', testMatch: 'smart-services.spec.ts', workers: 1,
  timeout: 180000, expect: { timeout: 60000 }, reporter: 'list',
  outputDir: './artifacts/services-acceptance/returning-browser',
  use: { baseURL: process.env.SERVICES_ACCEPTANCE_ORIGIN, serviceWorkers: 'block', trace: 'retain-on-failure' },
});
