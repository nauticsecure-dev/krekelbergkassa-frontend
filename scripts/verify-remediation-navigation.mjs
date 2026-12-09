import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
const root = path.resolve('artifacts/video01-local-fixes-20261205');
const runtime = JSON.parse(fs.readFileSync(path.join(root, 'runtime.json'), 'utf8'));
const browser = await chromium.launch();
const report = { ...runtime, checks: [], errors: [] };
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.on('pageerror', e => report.errors.push(e.message));
    await page.goto(runtime.origin + '/nl');
    await page.locator('header button[aria-haspopup="listbox"]').click();
    await page.getByRole('option').filter({ hasText: 'Français' }).click();
    await page.waitForURL('**/fr');
    await page.locator('main h1').waitFor();
    if (width === 390) {
      const messages = JSON.parse(fs.readFileSync('src/i18n/messages/fr.json', 'utf8'));
      await page.getByRole('button', { name: messages.header.mainMenu, exact: true }).click();
    }
    await page.locator('header a[href="/fr/contact"]').filter({ visible: true }).first().click();
    await page.waitForURL('**/fr/contact');
    await page.locator('main form').first().waitFor();
    const heading = await page.locator('main h1').first().innerText();
    if (!heading || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('Missing heading or horizontal overflow');
    report.checks.push({ width, journey: 'NL home → French selector → French contact via header/menu', heading, status: 'PASS', submitted: false });
    await context.close();
  }
  report.status = report.errors.length ? 'FAIL' : 'PASS';
} catch (e) { report.status = 'FAIL'; report.error = e.message; }
finally { await browser.close(); fs.writeFileSync(path.join(root, 'navigation.json'), JSON.stringify(report, null, 2)); }
console.log(JSON.stringify(report));
if (report.status !== 'PASS') process.exitCode = 1;
