import { defineConfig } from '@playwright/test';
import { browserProjects } from './tests/helpers/browser-projects';

export default defineConfig({
  testDir: './tests/browser', testMatch: ['cms-rich-text.spec.ts'],
  timeout: 180000, expect: { timeout: 20000 }, workers: 1, retries: 0,
  outputDir: 'test-results/inline-cms-20261203/cross-browser',
  reporter: [['list'], ['json', { outputFile: 'artifacts/inline-cms-20261203/browser-results.json' }]],
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3030', serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  // Firefox cannot create a page in the installed local runtime; keep this
  // executed evidence focused on the two available browser engines.
  projects: browserProjects(false).filter(project => project.name !== 'firefox'),
});
