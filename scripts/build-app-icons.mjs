import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Render the existing vector favicon at the sizes already declared in the PWA
// manifest. No new branding, remote assets or image-generation service is used.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');
fs.mkdirSync(path.join(root, 'public/icons'), { recursive: true });
const browser = await chromium.launch();
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;width:100%;height:100%;}svg{width:100%;height:100%;display:block;}</style>${svg}`);
    await page.screenshot({ path: path.join(root, `public/icons/icon-${size}.png`), omitBackground: true });
    await page.close();
    console.log(`Rendered icon-${size}.png from favicon.svg`);
  }
} finally { await browser.close(); }
