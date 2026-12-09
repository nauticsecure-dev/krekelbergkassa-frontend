import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({ timeout: 40000 });
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const output = path.join(frontend, 'artifacts/services-acceptance'); fs.mkdirSync(output, { recursive: true });
const retake = process.env.SERVICES_ACCEPTANCE_RETAKE === '1';
const returningOnly = process.env.SERVICES_RETURNING_ONLY === '1';
const previousEvidence = returningOnly ? JSON.parse(fs.readFileSync(path.join(output, 'attempt-4-evidence.json'))) : null;
const retainedChapters = returningOnly ? previousEvidence.chapters.filter(row => row.status === 'PASS')
  : retake ? JSON.parse(fs.readFileSync(path.join(output, 'attempt-2-evidence.json'))).chapters.slice(0, 2).filter(row => row.status === 'PASS') : [];
const runtime = fs.mkdtempSync(path.join(backend, 'storage/services-acceptance-'));
const storage = path.join(runtime, 'storage');
for (const folder of ['framework/views', 'framework/cache/data', 'framework/sessions', 'logs', 'app/private', 'app/public']) fs.mkdirSync(path.join(storage, folder), { recursive: true });
const database = path.join(runtime, 'acceptance.sqlite'); fs.writeFileSync(database, '');
const credentials = path.join(runtime, 'credentials.json');
const env = { ...process.env, SERVICES_ACCEPTANCE_ISOLATED: '1', SERVICES_ACCEPTANCE_OUTPUT: output, SERVICES_ACCEPTANCE_CREDENTIALS: credentials,
  APP_ENV: 'testing', APP_DEBUG: 'false', APP_KEY: 'base64:' + randomBytes(32).toString('base64'),
  DB_CONNECTION: 'sqlite', DB_DATABASE: database, DB_URL: '', DB_BUSY_TIMEOUT: '30000', DB_JOURNAL_MODE: 'WAL',
  LARAVEL_STORAGE_PATH: storage, VIEW_COMPILED_PATH: path.join(storage, 'framework/views'),
  APP_CONFIG_CACHE: path.join(runtime, 'config.php'), APP_ROUTES_CACHE: path.join(runtime, 'routes.php'),
  CACHE_STORE: 'file', SESSION_DRIVER: 'array', QUEUE_CONNECTION: 'sync', MAIL_MAILER: 'log', AUTH_MAIL_MAILER: 'array', AUTH_MAIL_RESEND_ENABLED: 'false',
  BROADCAST_CONNECTION: 'null', SIGNHOST_ENABLED: 'false', MOLLIE_KEY: '', MOLLIE_TEST_KEY: '', MOLLIE_LIVE_KEY: '',
  OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', TWILIO_ACCOUNT_SID: '', TWILIO_AUTH_TOKEN: '', SENTRY_DSN: '', SENTRY_LARAVEL_DSN: '',
  FILESYSTEM_DISK: 'local', FILESYSTEM_PUBLIC_ROOT: path.join(storage, 'app/public'),
  NEXT_DIST_DIR: '.next-services-acceptance', NEXT_PUBLIC_API_URL: '/api', E2E_DEV_LOW_MEMORY: '1', SITE_INDEXABLE: 'false',
  NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(frontend, 'tests/fixtures/journey-fonts.cjs'), SEED_ADMIN_PASSWORD: randomBytes(24).toString('base64url'),
};
const children = []; let browser, context, page, origin, apiOrigin, token, evidenceServer;
const report = { environment: 'isolated local Laravel + Next, synthetic data', productionWrites: false, externalEmailDelivery: false,
  ...(previousEvidence ? { mobileBookingSeconds: previousEvidence.mobileBookingSeconds, appointmentId: previousEvidence.appointmentId, simultaneousHttpRetryRequests: previousEvidence.simultaneousHttpRetryRequests } : {}),
  navigationRateLimitBypassed: true, source: 'Retained repository tariffs, user authorized test data', chapters: retainedChapters, errors: [], consoleErrors: [], failedResponses: [], status: 'RUNNING' };
const persist = () => fs.writeFileSync(path.join(output, 'evidence.json'), JSON.stringify(report, null, 2));
function run(exe, args, cwd, name) {
  const result = spawnSync(exe, args, { cwd, env, windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  fs.writeFileSync(path.join(runtime, name), (result.stdout || '') + (result.stderr || ''));
  if (result.error || result.status !== 0) throw new Error(name + ' failed');
}
function start(exe, args, cwd, name) {
  const fd = fs.openSync(path.join(runtime, name), 'a'); const child = spawn(exe, args, { cwd, env, windowsHide: true, stdio: ['ignore', fd, fd] });
  fs.closeSync(fd); children.push(child); return child;
}
async function port() { const s = net.createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise(r => s.close(r)); return p; }
async function ready(url, child) {
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('Test server exited');
    try { if ((await fetch(url, { signal: AbortSignal.timeout(10000) })).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 700));
  }
  throw new Error('Test server readiness timed out');
}
const pause = (ms = 1300) => page.waitForTimeout(ms);
async function visit(route) {
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { response = await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 120000 }); break; }
    catch (error) { if (attempt === 2 || !/ERR_NETWORK_CHANGED|ERR_CONNECTION_RESET/.test(error.message)) throw error; await pause(1000); }
  }
  expect(response.status()).toBe(200); await expect(page.locator('main')).toBeVisible();
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await pause();
}
async function chapter(title, action) {
  if (retainedChapters.some(row => row.title === title)) return;
  const row = { title, status: 'RUNNING', started: new Date().toISOString() }; report.chapters.push(row); persist(); console.log(title);
  try { await action(); row.status = 'PASS'; }
  catch (e) { row.status = 'FAIL'; row.error = e.message.slice(0, 1000); report.errors.push({ title, error: row.error }); await page.screenshot({ path: path.join(output, 'issue-' + report.chapters.length + '.png') }).catch(() => {}); }
  row.finished = new Date().toISOString(); persist();
}
async function api(method, route, data, authenticated = true) {
  const response = await fetch(apiOrigin + '/api/v1/' + route, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(authenticated ? { Authorization: 'Bearer ' + token } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}), signal: AbortSignal.timeout(60000) });
  const body = await response.json(); if (!response.ok) throw new Error(route + ': ' + response.status + ' ' + JSON.stringify(body).slice(0, 300)); return body;
}
let appointmentId, bookingPayload, originalRule;
try {
  console.log('Preparing isolated services acceptance database');
  run('php', ['artisan', 'migrate', '--force', '--no-interaction'], backend, 'migrations.txt');
  for (const name of ['UserSeeder', 'ProductSeeder', 'OpeningHourSeeder', 'SettingsSeeder']) run('php', ['artisan', 'db:seed', '--class=' + name, '--force', '--no-interaction'], backend, name + '.txt');
  run('php', ['scripts/services-acceptance-fixtures.php'], backend, 'fixtures.txt'); const access = JSON.parse(fs.readFileSync(credentials)); token = access.token;
  const apiPort = await port(); apiOrigin = env.APP_URL = 'http://127.0.0.1:' + apiPort;
  // Capture the actual messages sent through the local log transport. No inbox
  // delivery is claimed, and this router exists only inside the isolated run.
  const router = path.join(runtime, 'router.php');
  fs.writeFileSync(router, `<?php
require ${JSON.stringify(path.join(backend, 'vendor/autoload.php').replaceAll('\\','/'))};
$app=require ${JSON.stringify(path.join(backend, 'bootstrap/app.php').replaceAll('\\','/'))};
$app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();
// Navigation recording visits many locales rapidly. Normal limiter behavior
// remains enabled in the separately executed Laravel/browser tests.
Illuminate\\Support\\Facades\\RateLimiter::for('api', fn() => Illuminate\\Cache\\RateLimiting\\Limit::none());
Illuminate\\Support\\Facades\\Event::listen(Illuminate\\Mail\\Events\\MessageSent::class, function($event) {
 $message=$event->message; $id=hash('sha256',$message->toString()); $out=getenv('SERVICES_ACCEPTANCE_OUTPUT');
 file_put_contents($out.'/email-'.$id.'.html','<aside style="background:#102337;color:white;padding:20px">LOCAL CAPTURE — no external delivery<br>'.htmlspecialchars($message->getSubject()).'</aside>'.$message->getHtmlBody());
});
$app->handleRequest(Illuminate\\Http\\Request::capture());`);
  const apiChild = start('php', ['-d', 'memory_limit=512M', '-d', 'zend_extension=opcache', '-d', 'opcache.enable_cli=1', '-S', '127.0.0.1:' + apiPort, router], path.join(backend, 'public'), 'backend.txt');
  await ready(apiOrigin + '/api/health', apiChild);
  const webPort = await port(); origin = 'http://127.0.0.1:' + webPort; env.API_PROXY_TARGET = apiOrigin;
  const webChild = start(process.execPath, ['scripts/isolated-next-server.cjs', String(webPort)], frontend, 'frontend.txt');
  await ready(origin + '/nl/diensten', webChild);
  evidenceServer = http.createServer((request, response) => {
    const name = path.basename(new URL(request.url, 'http://localhost').pathname);
    const file = path.join(output, name); if (!/^(email-[a-f0-9]+\.html|saved-records\.json)$/.test(name) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/json' }); response.end(fs.readFileSync(file));
  }); await new Promise(r => evidenceServer.listen(0, '127.0.0.1', r));
  browser = await chromium.launch(); context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: path.join(output, 'raw-video'), size: { width: 1280, height: 900 } }, serviceWorkers: 'block' });
  // Block external widgets and providers; application API calls remain real.
  await context.route('**/*', route => { const u = new URL(route.request().url()); return ['127.0.0.1', 'localhost'].includes(u.hostname) ? route.continue() : route.abort(); });
  page = await context.newPage(); page.on('pageerror', e => report.consoleErrors.push(e.message));
  page.on('response', response => { if (response.status() >= 400 && response.status() !== 401) report.failedResponses.push({ path: new URL(response.url()).pathname, status: response.status() }); });
  const nl = JSON.parse(fs.readFileSync(path.join(frontend, 'src/i18n/messages/nl.json')));
  await chapter('Public services and pricing in NL, EN, DE and FR', async () => {
    for (const locale of ['nl', 'en', 'de', 'fr']) for (const slug of ['', '/kranen', '/afspuiten', '/weekje-op-wal', '/winterstalling', '/zelf-werken']) {
      console.log('Opening ' + locale + '/diensten' + slug);
      await visit('/' + locale + '/diensten' + slug); await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await page.screenshot({ path: path.join(output, locale + '-' + (slug.slice(1) || 'diensten') + '.png'), timeout: 10000 });
      if (await page.locator('#prijsberekening').count()) { await page.locator('#prijsberekening').scrollIntoViewIfNeeded(); await pause(); }
    }
  });
  await chapter('Guest calculator boundary prices, extras, VAT and unsupported dimensions', async () => {
    await visit('/nl/diensten'); const calc = page.locator('#prijsberekening'); const length = calc.getByRole('textbox', { name: nl.yardPricing.lengthMetres, exact: true });
    for (const [value, amount] of [['7,99', '90,00'], ['8,00', '100,00'], ['8,01', '100,00'], ['8,20', '100,00']]) { await length.fill(value); await expect(calc).toContainText(amount); await pause(); }
    await calc.getByRole('button', { name: 'Afspuiten', exact: true }).click(); await expect(calc).toContainText('170,00');
    await calc.getByText(nl.yardPricing.breakdown, { exact: true }).click(); await pause();
    await calc.getByRole('button', { name: 'Afspuiten', exact: true }).click(); await expect(calc).toContainText('100,00');
    await length.fill('17'); await expect(calc).toContainText(nl.yardPricing.priceOnRequest); await pause();
    await calc.getByRole('link', { name: nl.yardPricing.requestQuote, exact: true }).click(); await expect(page.locator('form textarea')).toHaveValue(/17/); await pause();
  });
  await chapter('Mobile new visitor calculator to submitted reservation', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); const began = Date.now(); await visit('/nl/diensten'); const calc = page.locator('#prijsberekening');
    await expect(calc).toContainText('100,00'); await calc.getByRole('button', { name: nl.nav.bookCrane, exact: true }).click();
    await expect(page).toHaveURL(/kraanafspraak\?selection=/); await expect(page.getByLabel('Lengte (cm)', { exact: true })).toHaveValue('820');
    for (const [label, value] of [[nl.crane.validation.firstName, 'Acceptance'], [nl.crane.email, 'services-visitor@example.test'], [nl.crane.address.street, 'Teststraat'], [nl.crane.address.houseNumber, '12'], [nl.crane.address.postalCode, '1234 AB'], [nl.crane.address.city, 'Teststad']]) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel('Naam boot', { exact: true }).fill('Acceptance Yacht');
    await page.getByRole('button', { name: 'Volgende maand', exact: true }).click();
    await page.locator('button:not([disabled])').filter({ hasText: /^5$/ }).click();
    await page.getByRole('button', { name: '09:00', exact: true }).click(); await pause(2000);
    await expect(page.getByRole('button', { name: '09:00', exact: true })).toHaveClass(/bg-navy-900/);
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/v1/booking') && r.request().method() === 'POST', { timeout: 60000 }),
      (async () => { await page.getByRole('button', { name: nl.crane.submit, exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: nl.crane.submit, exact: true }).click(); })(),
    ]);
    expect(response.status()).toBe(201); const body = await response.json(); bookingPayload = response.request().postDataJSON(); appointmentId = body.appointment_id;
    expect(body.status).toBe('pending_manual_review'); report.mobileBookingSeconds = Math.round((Date.now() - began) / 1000); report.appointmentId = appointmentId;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); await pause(3500);
  });
  await chapter('Actual local email capture and duplicate reservation retry', async () => {
    expect(appointmentId).toBeTruthy(); const duplicate = await api('POST', 'booking', bookingPayload, false); expect(duplicate.appointment_id).toBe(appointmentId);
    const concurrent = await Promise.all(Array.from({ length: 3 }, () => api('POST', 'booking', bookingPayload, false)));
    expect(concurrent.every(row => row.appointment_id === appointmentId)).toBe(true);
    const conflict = await fetch(apiOrigin + '/api/v1/booking', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...bookingPayload, submission_key: randomUUID() }) });
    expect([409, 422]).toContain(conflict.status); report.simultaneousHttpRetryRequests = 3;
    const files = fs.readdirSync(output).filter(name => name.startsWith('email-') && name.endsWith('.html') && fs.readFileSync(path.join(output, name), 'utf8').includes(appointmentId)); expect(files.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1280, height: 900 }); await page.goto('http://127.0.0.1:' + evidenceServer.address().port + '/' + files[0]); await pause(3500);
  });
  await chapter('Returning customer reuses profile, billing address and existing yacht', async () => {
    await context.addCookies([{ name: 'krek_portal_session', value: access.portalToken, url: origin }]);
    // Restore an existing authenticated portal session on the application origin.
    if (!returningOnly) {
      await page.goto(origin + '/nl/login', { waitUntil: 'domcontentloaded' });
      await page.evaluate(token => { localStorage.setItem('krek_portal_session', token); window.dispatchEvent(new Event('focus')); }, access.portalToken);
    }
    await visit('/nl/diensten'); const calc = page.locator('#prijsberekening');
    await calc.getByLabel(nl.login.chooseBoat, { exact: true }).selectOption(access.boatId);
    await expect(calc).toContainText('100,00'); await calc.getByRole('button', { name: nl.nav.bookCrane, exact: true }).click();
    await expect(page.getByLabel('Naam boot', { exact: true })).toHaveValue('Returning Yacht');
    await expect(page.getByLabel(nl.crane.validation.firstName, { exact: true })).toHaveValue('Returning');
    await expect(page.getByLabel(nl.crane.address.street, { exact: true })).toHaveValue('Teststraat');
    await page.getByRole('button', { name: 'Volgende maand', exact: true }).click();
    await page.locator('button:not([disabled])').filter({ hasText: /^5$/ }).click();
    await page.getByRole('button', { name: '11:00', exact: true }).click();
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/v1/portal/booking') && r.request().method() === 'POST', { timeout: 60000 }),
      (async () => { await page.getByRole('button', { name: nl.crane.submit, exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: nl.crane.submit, exact: true }).click(); })(),
    ]);
    expect(response.status()).toBe(201); expect(response.request().postDataJSON().boat_id).toBe(access.boatId); await pause(2500);
    await context.clearCookies();
  });
  await chapter('Super Admin reservation details and approval', async () => {
    expect(appointmentId).toBeTruthy(); await context.addCookies([{ name: 'krek_session', value: token, url: origin }]);
    await visit('/nl/admin/afspraken?appointment_id=' + appointmentId + '&decision=approve'); await expect(page.getByRole('dialog')).toBeVisible(); await pause(3500);
    const detail = await api('GET', 'appointments/' + appointmentId); expect(detail.status).toBe('pending_manual_review');
    const approved = page.waitForResponse(r => r.url().endsWith('/appointments/' + appointmentId + '/confirm') && r.request().method() === 'POST');
    await page.getByRole('dialog').getByRole('button', { name: nl.adminNew.appointments.confirm, exact: true }).click();
    expect((await approved).status()).toBe(200);
    const confirmed = await api('GET', 'appointments/' + appointmentId); expect(confirmed.status).toBe('confirmed');
    await page.reload(); await pause(2500);
  });
  await chapter('Tariff management publication, public refresh and preserved historical price', async () => {
    const rules = await api('GET', 'pricing/rules?product=KRANEN&include_inactive=true'); originalRule = rules.find(r => r.active && r.range_from_cm === 800 && r.channel === 'all'); expect(originalRule).toBeTruthy();
    await visit('/nl/admin/calculator/pricing?product=KRANEN&rule_id=' + originalRule.id); await pause(2500);
    const staged = await api('PATCH', 'pricing/rules/' + originalRule.id, { expected_revision: originalRule.revision, price_incl_vat: 11000, price_excl_vat: Math.round(11000 / 1.21), change_reason: 'Isolated acceptance temporary price' });
    await api('POST', 'pricing/drafts/' + staged.draft_id + '/publish', {});
    await visit('/nl/diensten'); await expect(page.locator('#prijsberekening')).toContainText('110,00'); await pause(2500);
    if (appointmentId) { const saved = await api('GET', 'appointments/' + appointmentId); expect(saved.price_snapshot.total_incl_vat).toBe(10000); }
    const restore = await api('PATCH', 'pricing/rules/' + originalRule.id, { expected_revision: originalRule.revision + 1, price_incl_vat: originalRule.price_incl_vat, price_excl_vat: originalRule.price_excl_vat, change_reason: 'Restore retained acceptance tariff' });
    await api('POST', 'pricing/drafts/' + restore.draft_id + '/publish', {}); await page.reload(); await expect(page.locator('#prijsberekening')).toContainText('100,00');
  });
  await chapter('Reservation rescheduling, cancellation and persisted notifications', async () => {
    expect(appointmentId).toBeTruthy(); const moved = await api('POST', 'appointments/' + appointmentId + '/reschedule', { date: bookingPayload.date, start_time: '14:00', notify_customer: true, staff_note: 'Isolated acceptance reschedule' });
    expect(moved.start_time).toBe('14:00'); await visit('/nl/admin/afspraken?appointment_id=' + appointmentId); await pause(2000);
    const cancelled = await api('POST', 'appointments/' + appointmentId + '/cancel', { reason: 'Isolated acceptance completed' }); expect(cancelled.status).toBe('cancelled');
    await page.reload(); await pause(2500);
  });
  run('php', ['scripts/services-acceptance-fixtures.php', 'export'], backend, 'export.txt');
  report.status = report.errors.length ? 'INCOMPLETE' : 'PASS_EXECUTED_CHECKS';
} catch (error) { report.status = 'INCOMPLETE'; report.errors.push({ setup: error.message }); console.error(error.message); }
finally {
  persist(); if (page) await page.screenshot({ path: path.join(output, 'final-frame.png') }).catch(() => {});
  const video = page?.video(); await context?.close(); if (video) { const source = await video.path(); const result = spawnSync('ffmpeg', ['-y', '-i', source, '-c:v', 'libx264', '-threads', '2', '-preset', 'ultrafast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(output, returningOnly ? 'workflow-returning.mp4' : retake ? 'workflow-retake.mp4' : 'Services-Pricing-Reservations-Acceptance.mp4')], { windowsHide: true, encoding: 'utf8' }); fs.writeFileSync(path.join(runtime, 'video-conversion.txt'), result.stderr || ''); }
  await browser?.close(); evidenceServer?.close(); for (const child of children.reverse()) { child.kill(); child.unref(); }
  console.log(JSON.stringify({ status: report.status, chapters: report.chapters.map(r => ({ title: r.title, status: r.status })), errors: report.errors, runtime }, null, 2));
}
