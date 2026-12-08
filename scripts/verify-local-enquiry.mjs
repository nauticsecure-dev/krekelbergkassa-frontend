import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(root, '../krekelbergkassa-backend');
// This smoke creates one clearly identified local enquiry. Never send real mail.
assert.match(fs.readFileSync(path.join(backend, '.env'), 'utf8'), /^MAIL_MAILER=log\s*$/m);
const directory = path.join(root, 'artifacts/website-acceptance');
fs.mkdirSync(directory, { recursive: true });
const logPath = path.join(backend, 'storage/logs/laravel.log');
const offset = fs.existsSync(logPath) ? fs.statSync(logPath).size : 0;
const marker = `LOCAL-ACCEPTANCE-ENQUIRY-${Date.now()}`;
const copy = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/messages/nl.json'), 'utf8')).contactPage;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.routeWebSocket('**/_next/webpack-hmr', socket => socket.close());
  const subjectsReady = page.waitForResponse(response => response.url().includes('/api/v1/contact-subjects') && response.status() === 200);
  await page.goto('http://localhost:3030/nl/contact', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await subjectsReady;
  const form = page.locator('form').filter({ has: page.locator('textarea') });
  await form.getByLabel(copy.fName, { exact: true }).fill('Acceptance Test — please disregard');
  await form.getByLabel(copy.fEmail, { exact: true }).fill('acceptance@example.invalid');
  await form.getByLabel(copy.fTopic, { exact: true }).click();
  await page.locator('[role="option"][data-option-value="algemeen"]').click();
  await form.locator('textarea').fill(`${marker}: Local mobile website verification only. No booking or quotation requested.`);
  const pending = page.waitForResponse(response => response.url().endsWith('/api/v1/contact') && response.request().method() === 'POST');
  await form.getByRole('button', { name: copy.fSubmit, exact: true }).click();
  const response = await pending;
  assert.equal(response.status(), 201, `Enquiry failed: ${JSON.stringify(await response.json())}`);
  assert.equal((await response.json()).message, 'ok');
  await page.getByText(copy.fSent, { exact: true }).waitFor({ timeout: 10000 });
  await page.screenshot({ path: path.join(directory, 'mobile-enquiry.png'), fullPage: true });
  const fd = fs.openSync(logPath, 'r');
  const buffer = Buffer.alloc(fs.statSync(logPath).size - offset);
  fs.readSync(fd, buffer, 0, buffer.length, offset); fs.closeSync(fd);
  const log = buffer.toString('utf8');
  const decoded = log.replace(/=\r?\n/g, '').replace(/=([A-F0-9]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  assert.ok(decoded.includes(marker), 'Submitted text missing from rendered log email');
  const replyTo = log.match(/^Reply-To: [^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/m)?.[0];
  assert.ok(replyTo?.includes('acceptance@example.invalid'), 'Reply-To does not match the submitted email');
  const recipient = log.match(/^To: (.+)$/m)?.[1]?.trim();
  assert.ok(recipient, 'Rendered email recipient missing');
  const result = { status: 'PASS', environment: 'local', viewport: '390x844', marker, recipient,
    persistence: 'Real Laravel contact endpoint returned 201', mail: 'Rendered log mail inspected; no external email delivery',
    externalInboxAcceptance: 'NOT VERIFIED' };
  fs.writeFileSync(path.join(directory, 'mobile-enquiry.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
