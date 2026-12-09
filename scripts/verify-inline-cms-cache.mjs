import { chromium } from '@playwright/test';
import fs from 'node:fs';
const output = process.env.CMS_CACHE_OUTPUT || new URL('../artifacts/inline-cms-20261203/cache-browser.json', import.meta.url);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const origin = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3030';
  // Seed the legacy cache before loading application JS, so automatic
  // production registration cannot activate the new worker before the setup.
  await page.goto(origin + '/sw.js');
  const result = await page.evaluate(async () => {
    const stale = await caches.open('krek-v2');
    await stale.put('/_next/static/old-editor.js', new Response('stale editor'));
    await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    const oldCacheRemoved = !(await caches.keys()).includes('krek-v2');
    return { oldCacheRemoved };
  });
  await page.goto(origin + '/offline');
  Object.assign(result, await page.evaluate(async () => {
    const chunk = [...document.scripts].find(script => script.src.includes('/_next/static/'))?.src;
    if (!chunk) throw new Error('No actual Next chunk on the page');
    const cache = await caches.open('krek-v3');
    await cache.put(chunk, new Response('poisoned cached chunk'));
    const response = await fetch(chunk);
    const chunkBypassedCacheStorage = response.ok && await response.text() !== 'poisoned cached chunk';
    await cache.delete(chunk);
    const workerResponse = await fetch('/sw.js');
    return { chunkBypassedCacheStorage, workerNotHttpCached: /no-store/.test(workerResponse.headers.get('cache-control') ?? ''),
      updateBypassesHttpCache: (await navigator.serviceWorker.getRegistration())?.updateViaCache === 'none' };
  }));
  await page.reload();
  result.refreshWorked = (await page.locator('body').innerText()).length > 0;
  result.status = Object.values(result).every(value => value === true) ? 'PASS' : 'FAIL';
  fs.writeFileSync(output, JSON.stringify({ environment: 'local real service worker', ...result }, null, 2));
  console.log(JSON.stringify(result));
  if (result.status !== 'PASS') process.exitCode = 1;
} finally { await browser.close(); }
