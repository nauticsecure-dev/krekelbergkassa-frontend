import { defineConfig, devices } from '@playwright/test';
const port = Number(process.env.VIDEO02_PORT ?? '3062');
const output = process.env.VIDEO02_OUTPUT ?? '../audit-output/backend-video02-20261207/browser';

export default defineConfig({
  testDir: './tests/browser', testMatch: ['cms-static-copy.spec.ts', 'cms-rich-text.spec.ts'],
  timeout: 180000, expect: { timeout: 30000 }, workers: 1, retries: 0,
  outputDir: output,
  reporter: [['list'], ['json', { outputFile: output + '-results.json' }]],
  use: { baseURL: `http://127.0.0.1:${port}`, serviceWorkers: 'block', trace: 'retain-on-failure',
    screenshot: 'only-on-failure', video: { mode: 'on', size: { width: 1280, height: 720 } } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.VIDEO02_EXTERNAL_SERVER === '1' ? undefined : { command: `node scripts/isolated-next-server.cjs ${port}`,
    env: { NEXT_DIST_DIR: `.next-video02-${port}`, NEXT_PUBLIC_API_URL: '/api', NEXT_TELEMETRY_DISABLED:'1', E2E_DEV_LOW_MEMORY:'1' },
    url:`http://127.0.0.1:${port}/nl`, timeout: 240000, reuseExistingServer:false },
});
