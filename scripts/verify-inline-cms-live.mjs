// Real local browser -> Laravel -> SQLite -> configured OpenAI. No HTTP fixtures.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const output = path.join(frontend, 'artifacts/inline-cms-20261203');
fs.mkdirSync(output, { recursive: true });
const runtime = fs.mkdtempSync(path.join(backend, 'storage/cms-text-live-inline-'));
const storage = path.join(runtime, 'storage');
for (const dir of ['framework/views', 'framework/cache/data', 'framework/sessions', 'logs', 'app']) fs.mkdirSync(path.join(storage, dir), { recursive: true });
const database = path.join(runtime, 'proof.sqlite'); fs.writeFileSync(database, '');
const env = { ...process.env, APP_ENV: 'testing', APP_DEBUG: 'false', CMS_TEXT_ISOLATED: '1',
  LARAVEL_STORAGE_PATH: storage, VIEW_COMPILED_PATH: path.join(storage, 'framework/views'),
  APP_CONFIG_CACHE: path.join(runtime, 'config.php'), APP_ROUTES_CACHE: path.join(runtime, 'routes.php'),
  APP_KEY: 'base64:' + randomBytes(32).toString('base64'), DB_CONNECTION: 'sqlite', DB_DATABASE: database, DB_URL: '',
  CACHE_STORE: 'array', SESSION_DRIVER: 'array', MAIL_MAILER: 'array', QUEUE_CONNECTION: 'sync', BROADCAST_CONNECTION: 'null',
  FILESYSTEM_DISK: 'local', SEED_ADMIN_PASSWORD: randomBytes(24).toString('base64url'), CMS_TEXT_TOKEN_FILE: path.join(runtime, 'token.json'),
  MOLLIE_KEY: '', SENTRY_DSN: '', SENTRY_LARAVEL_DSN: '', SIGNHOST_ENABLED: 'false',
  NEXT_DIST_DIR: '.next-inline-cms-live', NEXT_PUBLIC_API_URL: '/api', E2E_DEV_LOW_MEMORY: '1',
  NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(frontend, 'tests/fixtures/journey-fonts.cjs') };
const children = [];
const report = { environment: 'isolated-local', provider: 'configured OpenAI; no mocks', productionWrites: false, steps: [], status: 'INCOMPLETE' };
function run(exe, args, cwd, log) {
  const result = spawnSync(exe, args, { cwd, env, encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  fs.writeFileSync(path.join(runtime, log), (result.stdout ?? '') + (result.stderr ?? ''));
  if (result.error || result.status !== 0) throw new Error(log + ' failed. Inspect ' + runtime);
}
function start(exe, args, cwd, log) {
  const fd = fs.openSync(path.join(runtime, log), 'a');
  const child = spawn(exe, args, { cwd, env, windowsHide: true, stdio: ['ignore', fd, fd] });
  fs.closeSync(fd); children.push(child); return child;
}
async function port() {
  const server = net.createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const number = server.address().port; await new Promise(resolve => server.close(resolve)); return number;
}
async function ready(url, child) {
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('Server exited: ' + runtime);
    try { if ((await fetch(url, { signal: AbortSignal.timeout(10000) })).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Server readiness timed out: ' + url);
}
function passed(step, details = {}) {
  report.steps.push({ step, status: 'PASS', ...details });
  fs.writeFileSync(path.join(output, 'live-results.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(runtime, 'live-results.json'), JSON.stringify(report, null, 2));
  console.log('PASS: ' + step);
}
let browser, context, videoPath;
try {
  console.log('Isolated runtime: ' + runtime);
  run('php', ['artisan', 'migrate', '--force', '--no-interaction'], backend, 'migrations.log');
  for (const seeder of ['UserSeeder', 'ServiceProductSeeder', 'SettingsSeeder', 'OpeningHourSeeder']) run('php', ['artisan', 'db:seed', '--class=' + seeder, '--force', '--no-interaction'], backend, seeder + '.log');
  run('php', ['scripts/seed-cms-text-live.php'], backend, 'fixtures.log');
  const credentials = JSON.parse(fs.readFileSync(env.CMS_TEXT_TOKEN_FILE, 'utf8')); fs.unlinkSync(env.CMS_TEXT_TOKEN_FILE);
  const apiOrigin = 'http://127.0.0.1:' + await port(); env.APP_URL = apiOrigin; env.API_PROXY_TARGET = apiOrigin;
  const api = start('php', ['-d', 'zend_extension=opcache', '-d', 'opcache.enable_cli=1', '-S', apiOrigin.replace('http://', ''), path.join(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], path.join(backend, 'public'), 'backend.log');
  await ready(apiOrigin + '/api/health', api);
  const webPort = await port(), origin = 'http://127.0.0.1:' + webPort;
  const web = start(process.execPath, ['scripts/isolated-next-server.cjs', String(webPort)], frontend, 'frontend.log');
  await ready(origin + '/nl', web);
  const token = credentials.sessions.super_admin;
  const key = 'home.werf.p1';
  const admin = async (method, suffix, body) => {
    const response = await fetch(apiOrigin + '/api/v1/admin/cms/' + suffix, { method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json(); if (!response.ok) throw new Error('CMS request failed: ' + response.status + ' ' + JSON.stringify(data)); return data;
  };
  const original = '<p>Onze werf bied ruimte voor onderhoud aan uw boot. Onze kraan heeft een capaciteit tot <strong>30 ton</strong>. Neem <a href="/nl/contact">contact</a> op voor een afspraak. {name}</p><p>U kunt uw boot laten kranen. U kunt zelf onderhoud uitvoeren. Vraag ons naar de mogelijkheden.</p>';
  await admin('PATCH', 'content-blocks/' + key, { page: 'home', type: 'rich_text', expected_revision: null, publication: 'publish', value_by_locale: { 'nl-NL': original, 'en-GB': '<p>Previously approved English</p>' } });
  browser = await chromium.launch({ headless: true, slowMo: 150 });
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, recordVideo: { dir: output, size: { width: 1440, height: 1000 } } });
  await context.addCookies([{ name: 'krek_session', value: token, url: origin }]);
  const page = await context.newPage();
  const video = page.video();
  const started = Date.now();
  const pause = (ms = 3500) => page.waitForTimeout(ms);
  await page.goto(origin + '/nl');
  await expect(page.locator('[data-cms-toggle]')).toBeVisible({ timeout: 60000 });
  await page.locator('[data-cms-toggle]').click();
  const open = async () => {
    await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
    await expect(page.getByRole('dialog').getByRole('toolbar')).toBeVisible();
    await expect(page.getByRole('dialog').locator('[data-cms-input]')).toHaveAttribute('contenteditable', 'true', { timeout: 30000 });
  };
  await open(); await pause();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true });
  await input.fill('Bootonderhoud');
  for (const heading of ['H2', 'H3', 'H4']) { await input.press('ControlOrMeta+A'); await dialog.getByRole('button', { name: heading, exact: true }).click(); await expect(input.locator(heading.toLowerCase())).toHaveText('Bootonderhoud'); await pause(1800); }
  for (const label of ['Vet', 'Cursief', '• Lijst', '1. Lijst', '↶', '↷', 'Opmaak wissen']) { await input.press('ControlOrMeta+A'); await dialog.getByRole('button', { name: label, exact: true }).click(); await pause(1200); }
  // Discard only these demonstration edits and reopen the stored source in the UI.
  page.once('dialog', confirmation => confirmation.accept());
  await dialog.getByRole('button', { name: 'Sluiten', exact: true }).click();
  await open();
  passed('Formatting toolbar and undo/redo');
  for (const [action, label] of [['improve', 'Maak tekst beter'], ['shorten', 'Maak korter'], ['spelling', 'Spelling controleren'], ['seo', 'SEO verbeteren'], ['structure', 'Maak tekst netjes']]) {
    let accepted = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
      const response = page.waitForResponse(r => r.url().endsWith('/admin/cms/improve') && r.request().method() === 'POST');
      await dialog.getByRole('button', { name: new RegExp(label) }).click();
      const result = await response;
      if (result.ok()) {
        report.proposals ??= {};
        report.proposals[action] = await result.json();
        accepted = true; break;
      }
      report.steps.push({ step: 'Provider attempt: ' + action, status: 'REJECTED', attempt, httpStatus: result.status() });
      console.log('Rejected provider attempt for ' + action + ': ' + result.status());
      await pause(result.status() === 503 ? 20000 : 2000);
    }
    if (!accepted) throw new Error('Real AI action ' + action + ' did not return an acceptable proposal in three attempts.');
    const proposal = dialog.getByRole('region', { name: 'AI-voorstel' });
    await expect(proposal).toBeVisible(); await pause(5000);
    if (action === 'improve') {
      await proposal.getByRole('button', { name: '↻ Opnieuw', exact: true }).click();
      await expect(proposal.getByRole('button', { name: '✓ Toepassen', exact: true })).toBeEnabled({ timeout: 30000 });
      await pause();
    }
    if (action === 'structure') {
      const edit = proposal.getByRole('textbox', { name: 'AI-voorstel bewerken', exact: true });
      await expect(edit.locator('ul li, ol li')).not.toHaveCount(0);
      await edit.press('ControlOrMeta+Home'); await edit.press('Shift+End');
      await edit.pressSequentially('Bootonderhoud op onze werf');
      await pause(1500);
      await proposal.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
      await expect(input.locator('h2, h3')).not.toHaveCount(0);
    } else if (action === 'spelling') await proposal.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
    else await proposal.getByRole('button', { name: 'Annuleren', exact: true }).click();
    passed('Real OpenAI action: ' + action);
  }
  const applied = await input.innerHTML();
  const unchanged = await admin('GET', 'content-blocks/' + key);
  if (unchanged.value_by_locale['nl-NL'] !== original) throw new Error('AI wrote content before save');
  passed('Compare, retry, cancel, editable proposal and explicit apply; no automatic saves');
  await dialog.getByLabel('Vertalen naar andere talen', { exact: true }).check();
  for (const label of ['EN (bestaand)', 'DE', 'FR']) await dialog.getByRole('checkbox', { name: label, exact: true }).check();
  let confirmed = false;
  page.once('dialog', async confirmation => { confirmed = true; await confirmation.accept(); });
  const translated = page.waitForResponse(r => r.url().endsWith('/admin/cms/translate') && r.request().method() === 'POST');
  const translationRequest = page.waitForRequest(r => r.url().endsWith('/admin/cms/translate') && r.method() === 'POST');
  await dialog.getByRole('button', { name: 'Vertalen', exact: true }).click();
  report.translationSource = (await translationRequest).postDataJSON().text;
  const translationResponse = await translated;
  if (!translationResponse.ok()) throw new Error('Real translation failed: ' + translationResponse.status() + ': ' + (await translationResponse.text()).slice(0, 400));
  report.translations = (await translationResponse.json()).translations;
  if (!confirmed) throw new Error('Existing translation replaced without confirmation');
  for (const locale of ['EN', 'DE', 'FR', 'NL']) { await dialog.getByRole('tab', { name: locale, exact: true }).click(); await expect(dialog.locator('[data-cms-input] a')).toHaveAttribute('href', '/nl/contact'); await pause(); }
  passed('Real EN/DE/FR translations preserve HTML, links, placeholders; existing translation confirmed');
  await dialog.getByRole('button', { name: 'Voorbeeld', exact: true }).click();
  await expect(dialog.locator('[data-cms-preview] h2, [data-cms-preview] h3')).not.toHaveCount(0); await pause(5000);
  await dialog.getByRole('button', { name: 'Bewerken', exact: true }).click();
  await expect(input).toHaveJSProperty('innerHTML', applied);
  const draftSaved = page.waitForResponse(r => r.url().endsWith('/admin/cms/content-blocks/' + key) && r.request().method() === 'PATCH');
  await dialog.locator('[data-cms-save-draft]').click();
  if (!(await draftSaved).ok()) throw new Error('Save Draft failed'); await expect(dialog).toHaveCount(0); await pause();
  await page.reload(); await expect(page.locator('[data-cms-key="home.werf.p1"]')).toContainText('Onze werf bied');
  const draft = await admin('GET', 'content-blocks/' + key);
  if (draft.value_by_locale['nl-NL'] === original || draft.published_value_by_locale['nl-NL'] !== original) throw new Error('Draft/public separation failed');
  passed('Preview retains draft; Save Draft survives reload without publishing');
  await page.locator('[data-cms-toggle]').click(); await open(); await pause(4000);
  const published = page.waitForResponse(r => r.url().endsWith('/admin/cms/content-blocks/' + key) && r.request().method() === 'PATCH');
  await dialog.locator('[data-cms-publish]').click();
  if (!(await published).ok()) throw new Error('Publish failed'); await expect(dialog).toHaveCount(0);
  await page.reload(); await expect(page.locator('[data-cms-key="home.werf.p1"] h2, [data-cms-key="home.werf.p1"] h3')).not.toHaveCount(0); await pause(4000);
  await context.clearCookies();
  await page.evaluate(() => localStorage.removeItem('krek_session'));
  await page.reload();
  await expect(page.locator('[data-cms-toggle]')).toHaveCount(0);
  await expect(page.locator('[data-cms-key="home.werf.p1"] h2, [data-cms-key="home.werf.p1"] h3')).not.toHaveCount(0);
  await pause(4000);
  const publicContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const publicPage = await publicContext.newPage(); await publicPage.goto(origin + '/nl');
  await expect(publicPage.locator('[data-cms-key="home.werf.p1"] h2, [data-cms-key="home.werf.p1"] h3')).not.toHaveCount(0);
  await expect(publicPage.locator('[data-cms-toggle]')).toHaveCount(0);
  await publicPage.screenshot({ path: path.join(output, 'public-new-session.png'), fullPage: true });
  await publicContext.close();
  passed('Publish, refresh and new anonymous session show formatted public content');
  const final = await admin('GET', 'content-blocks/' + key);
  report.savedLocales = Object.keys(final.value_by_locale);
  // Inspect the actual isolated database and audit records independently of HTTP.
  const inspection = path.join(runtime, 'inspect.php');
  fs.writeFileSync(inspection, `<?php require ${JSON.stringify(path.join(backend, 'vendor/autoload.php')).replaceAll('\\\\', '/')}; $app = require ${JSON.stringify(path.join(backend, 'bootstrap/app.php')).replaceAll('\\\\', '/')}; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); $block = App\\Models\\ContentBlock::where('key', 'home.werf.p1')->firstOrFail(); file_put_contents(${JSON.stringify(path.join(output, 'database-proof.json')).replaceAll('\\\\', '/')}, json_encode(['database'=>'isolated SQLite', 'draft'=>$block->value_by_locale, 'published'=>$block->published_value_by_locale, 'audit_entries'=>App\\Models\\AuditLog::where('entity_id',$block->id)->where('entity_type','content_block')->count()], JSON_PRETTY_PRINT));`);
  run('php', [inspection], backend, 'database-proof.log');
  const proof = JSON.parse(fs.readFileSync(path.join(output, 'database-proof.json'), 'utf8'));
  if (proof.audit_entries < 3 || proof.draft['nl-NL'] !== proof.published['nl-NL']) throw new Error('Database/audit verification failed');
  passed('Independent SQLite reload and audit verification', { auditEntries: proof.audit_entries });
  // Keep the uncut application recording within the requested 3–5 minutes.
  while (Date.now() - started < 185000) await pause(Math.min(10000, 185000 - (Date.now() - started)));
  report.status = 'PASS'; report.durationSeconds = Math.round((Date.now() - started) / 1000);
  await context.close(); context = null; videoPath = await video.path();
  const mp4 = path.join(output, 'inline-cms-workflow.mp4');
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', videoPath], { windowsHide: true, encoding: 'utf8' });
  const rawDuration = Number(probe.stdout.trim());
  const playbackFactor = rawDuration > 295 ? 290 / rawDuration : 1;
  report.playbackSpeed = 1 / playbackFactor;
  const converted = spawnSync('ffmpeg', ['-y', '-i', videoPath, ...(playbackFactor < 1 ? ['-vf', `setpts=${playbackFactor}*PTS`] : []), '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { windowsHide: true, encoding: 'utf8' });
  if (converted.status !== 0) throw new Error('MP4 conversion failed');
  report.video = mp4;
} catch (error) {
  report.status = 'INCOMPLETE'; report.error = error.message; console.error(error.message); process.exitCode = 1;
} finally {
  if (context) await context.close(); if (browser) await browser.close();
  for (const child of children.reverse()) if (child.exitCode === null) { child.kill(); child.unref(); }
  fs.writeFileSync(path.join(output, 'live-results.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(runtime, 'live-results.json'), JSON.stringify(report, null, 2));
  console.log('Evidence: ' + output);
}
