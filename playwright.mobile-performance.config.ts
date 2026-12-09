import {defineConfig} from '@playwright/test';
import acceptance from './playwright.acceptance.config';
export default defineConfig({...acceptance,testMatch:[
  'cms-rich-text.spec.ts','cms-session-safety.spec.ts','contact-routing.spec.ts',
  'pwa-hydration.spec.ts','hiswa-card.spec.ts','cms-deferred-faq.spec.ts',
  'cms-media.spec.ts','mobile-performance.spec.ts',
]});
