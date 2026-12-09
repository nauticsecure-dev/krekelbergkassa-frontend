import base from './playwright.smart-services.config';
import { defineConfig } from '@playwright/test';

export default defineConfig({ ...base,
  testMatch: ['smart-services.spec.ts', 'pricing-permissions.spec.ts', 'pricing-catalog-flow.spec.ts', 'contact-routing.spec.ts'],
  outputDir: './artifacts/services-acceptance/fixture-browser',
  use: { ...base.use, video: 'on' },
});
