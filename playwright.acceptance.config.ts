import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  testMatch: ['cms-rich-text.spec.ts', 'cms-session-safety.spec.ts', 'contact-routing.spec.ts', 'website-acceptance.spec.ts', 'pwa-hydration.spec.ts', 'hiswa-card.spec.ts', 'cms-deferred-faq.spec.ts'],
  timeout: 120_000, expect: { timeout: 20_000 }, workers: 1, retries: 0,
  outputDir: process.env.ACCEPTANCE_OUTPUT_DIR || 'artifacts/website-acceptance/browser',
  reporter: [['list'], ['json', { outputFile: process.env.ACCEPTANCE_REPORT || 'artifacts/website-acceptance/browser-results.json' }]],
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3030', navigationTimeout: 60_000, actionTimeout: 30_000, serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
