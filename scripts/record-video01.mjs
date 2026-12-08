import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chromium, expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({timeout:30000});
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const localReverification = process.env.VIDEO01_LOCAL_REVERIFY === '1';
const formatRetake = process.env.VIDEO01_FORMAT_RETAKE === '1';
const publicationRetake = process.env.VIDEO01_PUBLICATION_RETAKE === '1';
const finishRetake = process.env.VIDEO01_FINISH_RETAKE === '1';
const cmsRetake = localReverification || finishRetake || publicationRetake || formatRetake || process.env.VIDEO01_CMS_RETAKE === '1';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const output = path.join(frontend, localReverification ? 'artifacts/video01-reverification-20261205/local-workflow' : finishRetake ? 'artifacts/video01/completion-retake' : publicationRetake ? 'artifacts/video01/publication-retake' : formatRetake ? 'artifacts/video01/format-retake' : cmsRetake ? 'artifacts/video01/cms-retake' : 'artifacts/video01');
fs.mkdirSync(output, { recursive: true });
const runtime = fs.mkdtempSync(path.join(backend, 'storage/cms-text-live-video01-'));
const storage = path.join(runtime, 'storage');
for (const name of ['framework/views', 'framework/cache/data', 'framework/sessions', 'logs', 'app/private', 'app/public']) fs.mkdirSync(path.join(storage, name), { recursive: true });
const database = path.join(runtime, 'video.sqlite'); fs.writeFileSync(database, '');
const password = randomBytes(24).toString('base64url');
const env = { ...process.env, APP_ENV: 'testing', APP_DEBUG: 'false', VIDEO01_ISOLATED: '1',
  VIDEO01_OUTPUT: output, VIDEO01_PASSWORD: password, VIDEO01_TOKEN_FILE: path.join(runtime, 'credentials.json'),
  APP_KEY: 'base64:' + randomBytes(32).toString('base64'), DB_CONNECTION: 'sqlite', DB_DATABASE: database, DB_URL: '',
  DB_BUSY_TIMEOUT:'15000', DB_JOURNAL_MODE:'WAL',
  LARAVEL_STORAGE_PATH: storage, VIEW_COMPILED_PATH: path.join(storage, 'framework/views'),
  APP_CONFIG_CACHE: path.join(runtime, 'config.php'), APP_ROUTES_CACHE: path.join(runtime, 'routes.php'),
  FILESYSTEM_PUBLIC_ROOT: path.join(storage, 'app/public'), FILESYSTEM_CMS_DISK: 'public', FILESYSTEM_DISK: 'local',
  CACHE_STORE: 'array', SESSION_DRIVER: 'array', QUEUE_CONNECTION: 'sync', MAIL_MAILER: 'log', AUTH_MAIL_MAILER: 'array',
  AUTH_MAIL_RESEND_ENABLED: 'false', BROADCAST_CONNECTION: 'null', SIGNHOST_ENABLED: 'false',
  SEED_ADMIN_PASSWORD: randomBytes(24).toString('base64url'), MOLLIE_KEY: '', MOLLIE_TEST_KEY: '', MOLLIE_LIVE_KEY: '',
  // User explicitly declined fresh AI requests for this recording. An empty
  // key makes the Laravel controller return 503 before any provider call.
  OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '',
  TWILIO_ACCOUNT_SID: '', TWILIO_AUTH_TOKEN: '', SENTRY_DSN: '', SENTRY_LARAVEL_DSN: '',
  NEXT_DIST_DIR: localReverification ? '.next-video01-local-production-20261205' : finishRetake ? '.next-video01-completion' : publicationRetake ? '.next-video01-publication' : formatRetake ? '.next-video01-format' : cmsRetake ? '.next-video01-cms' : '.next-video01', NEXT_PUBLIC_API_URL: '/api', E2E_DEV_LOW_MEMORY: '1',
  SITE_INDEXABLE: 'false', SITE_URL: 'https://www.krekelberg-nautic.nl', NEXT_TELEMETRY_DISABLED:'1',
  ...(localReverification ? { NODE_OPTIONS: ((process.env.NODE_OPTIONS || '')+' --max-old-space-size=1536').trim() } : {}),
};
const nl = JSON.parse(fs.readFileSync(path.join(frontend, 'src/i18n/messages/nl.json')));
const children = [];
const report = { title: 'VIDEO 01 — COMPLETE WEBSITE & INLINE CMS ACCEPTANCE', environment: 'isolated local application',
  realLaravel: true, realDatabase: 'SQLite', freshExternalAiRequests: false, aiConfigurationDisabled: true, productionWrites: false,
  externalEmailDeliveryVerified: false, chapters: [], errors: [], status: 'INCOMPLETE' };
let browser, context, page, recording, started, api, token, origin, apiOrigin;
const stamp = () => Math.max(0, ((Date.now() - started) / 1000) || 0);
const persist = () => fs.writeFileSync(path.join(output, 'video01-evidence.json'), JSON.stringify(report, null, 2));
function run(exe, args, cwd, log) {
  const result = spawnSync(exe, args, { cwd, env, windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  fs.writeFileSync(path.join(runtime, log), `${result.stdout || ''}${result.stderr || ''}`);
  if (result.error || result.status !== 0) throw new Error(`${log} failed; inspect the isolated runtime.`);
}
function start(exe, args, cwd, log, overrides = {}) {
  const fd = fs.openSync(path.join(runtime, log), 'a');
  const child = spawn(exe, args, { cwd, env: { ...env, ...overrides }, windowsHide: true, stdio: ['ignore', fd, fd] });
  fs.closeSync(fd); children.push(child); return child;
}
async function freePort() {
  const server = net.createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const value = server.address().port; await new Promise(resolve => server.close(resolve)); return value;
}
async function ready(url, child) {
  const end = Date.now() + 240000;
  while (Date.now() < end) {
    if (child.exitCode !== null) throw new Error('An isolated server exited.');
    try { if ((await fetch(url, { signal: AbortSignal.timeout(12000) })).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Isolated server readiness timed out.');
}
const pause = (ms = 2200) => page.waitForTimeout(ms);
async function click(locator) { await locator.scrollIntoViewIfNeeded(); await pause(350); await locator.click(); await pause(900); }
async function visit(route) {
  await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await expect(page.locator('main')).toBeVisible(); await pause(1600);
  if(cmsRetake){await page.waitForLoadState('networkidle',{timeout:45000}).catch(()=>{});await pause(4000);}
  await page.evaluate(()=>{if(document.getElementById('video01-pointer'))return;
    const pointer=document.createElement('div');pointer.id='video01-pointer';pointer.setAttribute('aria-hidden','true');
    pointer.style.cssText='position:fixed;left:-50px;top:-50px;width:20px;height:20px;border:2px solid #ef4444;background:rgba(239,68,68,.16);border-radius:50%;pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%)';
    document.body.appendChild(pointer);addEventListener('pointermove',event=>{pointer.style.left=event.clientX+'px';pointer.style.top=event.clientY+'px';});});
}
async function scrollPage() {
  await page.mouse.move(Math.min(700, page.viewportSize().width - 30), 400);
  let previous = -1;
  for (let i = 0; i < 60; i++) {
    const state = await page.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
    if (state.y >= state.max - 2 || state.y === previous) break;
    previous = state.y; await page.mouse.wheel(0, 430); await pause(1050);
  }
  await pause(1600);
}
async function chapter(title, detail, action) {
  if(cmsRetake && /^(01|02|03|04) /.test(title))return;
  if(formatRetake && !/^(05|06) /.test(title))return;
  if(publicationRetake && !/^(05|09|12) /.test(title))return;
  if(finishRetake && !/^(05|09|10|11|12) /.test(title))return;
  if(localReverification && title.startsWith('13 '))return;
  if(localReverification && title.startsWith('07 '))detail='All seven existing writing controls shown; live AI generation BLOCKED by the instruction excluding live requests.';
  if(localReverification && title.startsWith('09 '))detail='Manually prepared translations; real local draft, publish, four languages and refresh; no fresh AI requests.';
  const row = { title, detail, start: stamp(), status: 'RUNNING' }; report.chapters.push(row); persist();
  console.log('Recording: ' + title);
  try { await action(); row.status = 'PASS'; }
  catch (error) {
    row.status = 'INCOMPLETE'; row.error = error.message.slice(0, 500);
    report.errors.push({ chapter: title, message: row.error });
    persist();
    await page.screenshot({ path: path.join(output, `chapter-${report.chapters.length}-issue.png`), timeout:10000 }).catch(() => {});
    console.log('Needs attention: ' + title + ': ' + row.error);
    page.once('dialog', confirmation => confirmation.accept());
    await page.keyboard.press('Escape').catch(() => {});
  }
  row.end = stamp(); persist(); console.log(row.status + ': ' + title);
}
async function admin(method, suffix, body) {
  const response = await fetch(apiOrigin + '/api/v1/admin/cms/' + suffix, {
    method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(40000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error('CMS operation returned ' + response.status + ': ' + (data.message || 'request rejected'));
  return data;
}
async function openParagraph() {
  await click(page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]'));
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-cms-input]')).toHaveAttribute('contenteditable', 'true', { timeout: 30000 });
  return dialog;
}
async function discard(dialog) {
  page.once('dialog', confirmation => confirmation.accept());
  await click(dialog.getByRole('button', { name: 'Sluiten', exact: true }));
  await expect(dialog).toHaveCount(0);
}
async function editing() {
  if (await page.locator('[data-cms-toggle]').getAttribute('aria-pressed') !== 'true') await click(page.locator('[data-cms-toggle]'));
}
async function selectText(input, text) {
  await input.evaluate((element, text) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT); let node;
    while ((node = walker.nextNode())) { const index = node.textContent.indexOf(text); if (index < 0) continue;
      const range = document.createRange(); range.setStart(node, index); range.setEnd(node, index + text.length);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); element.focus(); return;
    }
    throw new Error('The text to select was not found.');
  }, text); await pause(1000);
}
async function evidence(title, body, name) {
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(title)}</title><style>body{font:22px/1.6 Arial;background:#102337;color:#eef4fa;padding:48px;max-width:1200px;margin:auto}h1{font-size:38px;color:#e8be73}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:19px/1.5 Consolas;background:#18334e;padding:24px;border-radius:12px}p{max-width:1100px}.note{color:#e8be73}</style><h1>${escape(title)}</h1><p class="note">Video 01 evidence viewer · isolated local demonstration · no production acceptance implied</p><pre>${escape(body)}</pre></html>`;
  const file = path.join(output, name); fs.writeFileSync(file, html);
  await page.goto(pathToFileURL(file).href); await pause(5000); await scrollPage();
}
async function fillPreparedTranslation(dialog, html) {
  const parts=await page.evaluate(html=>{const element=document.createElement('div');element.innerHTML=html;
    return {heading:element.querySelector('h2,h3,h4')?.textContent || 'Bootonderhoud',
      body:element.querySelector('p')?.textContent || element.textContent,
      bold:element.querySelector('strong,b')?.textContent,
      link:element.querySelector('a')?{text:element.querySelector('a').textContent,href:element.querySelector('a').getAttribute('href')}:null};},html);
  const input=dialog.locator('[data-cms-input]'); await input.fill(parts.body);
  await input.press('ControlOrMeta+A'); await click(dialog.getByRole('button',{name:'Opmaak wissen',exact:true}));
  await input.press('ControlOrMeta+Home'); await input.press('Enter'); await input.press('ArrowUp');
  await input.pressSequentially(parts.heading,{delay:35}); await input.press('Home'); await input.press('Shift+End');
  await click(dialog.getByRole('button',{name:'H2',exact:true}));
  if(parts.bold){await selectText(input,parts.bold);await click(dialog.getByRole('button',{name:'Vet',exact:true}));}
  if(parts.link){await selectText(input,parts.link.text);await click(dialog.getByRole('button',{name:'Link',exact:true}));
    await dialog.getByRole('textbox',{name:'Linkadres'}).fill(parts.link.href);await click(dialog.getByRole('button',{name:'Toepassen',exact:true}));}
}
let router;
const startApi = (overrides = {}) => start('php', ['-d', 'memory_limit=512M', '-d', 'opcache.enable_cli=1', '-S', apiOrigin.replace('http://', ''), router], path.join(backend, 'public'), 'backend.log', overrides);
async function startPool(){
  const ports=[];
  for(let i=0;i<3;i++){
    const port=await freePort();ports.push(port);
    const child=start('php',['-d','memory_limit=512M','-d','opcache.enable_cli=1','-S','127.0.0.1:'+port,router],path.join(backend,'public'),'backend-worker-'+i+'.log');
    await ready('http://127.0.0.1:'+port+'/api/health',child);
  }
  return start(process.execPath,['scripts/video01-api-pool.cjs',new URL(apiOrigin).port,...ports.map(String)],frontend,'api-pool.log');
}
async function buildProduction(){
  const child=start(process.execPath,['node_modules/next/dist/bin/next','build'],frontend,'production-build.log');
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
  if(code!==0)throw Error('Production build failed; inspect production-build.log in the isolated runtime.');
}

try {
  console.log('Preparing real isolated Laravel/SQLite runtime: ' + runtime);
  run('php', ['artisan', 'migrate', '--force', '--no-interaction'], backend, 'migrations.log');
  for (const seeder of ['UserSeeder', 'ServiceProductSeeder', 'SettingsSeeder', 'OpeningHourSeeder', 'ContactSubjectSeeder'])
    run('php', ['artisan', 'db:seed', '--class=' + seeder, '--force', '--no-interaction'], backend, seeder + '.log');
  run('php', ['scripts/video01-fixtures.php'], backend, 'video-fixtures.log');
  const seeded = JSON.parse(fs.readFileSync(env.VIDEO01_TOKEN_FILE)); fs.unlinkSync(env.VIDEO01_TOKEN_FILE); token = seeded.token;
  apiOrigin = 'http://127.0.0.1:' + await freePort(); env.APP_URL = apiOrigin; env.API_PROXY_TARGET = apiOrigin;
  router = path.join(runtime, 'router.php');
  fs.writeFileSync(router, `<?php
$uri = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (str_starts_with($uri, '/storage/')) {
  $root = realpath(getenv('FILESYSTEM_PUBLIC_ROOT')); $file = realpath($root.'/'.substr($uri,9));
  if (!$file || !str_starts_with(strtolower($file), strtolower($root.DIRECTORY_SEPARATOR)) || !is_file($file)) { http_response_code(404); return; }
  $type = mime_content_type($file); if (!str_starts_with($type, 'image/')) { http_response_code(404); return; }
  header('Content-Type: '.$type); header('Access-Control-Allow-Origin: *'); readfile($file); return;
}
require ${JSON.stringify(path.join(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')).replaceAll('\\\\','/')};`);
  api = cmsRetake ? await startPool() : startApi(); await ready(apiOrigin + '/api/health', api);
  if(localReverification){
    console.log('Building current local production frontend for verification…');
    run(process.execPath,['scripts/build-cms-registry.mjs','--check'],frontend,'registry-check.log');
    await buildProduction();
    env.VIDEO01_PRODUCTION_DIST=env.NEXT_DIST_DIR;
  }
  const webPort = await freePort(); origin = 'http://127.0.0.1:' + webPort;
  const web = start(process.execPath, ['scripts/isolated-next-server.cjs', String(webPort)], frontend, 'frontend.log');
  if(localReverification){report.origin=origin;report.apiOrigin=apiOrigin;report.buildMode='production bundle, local isolated database';persist();}
  const routes = ['', '/diensten', '/diensten/winterstalling', '/diensten/afspuiten', '/diensten/weekje-op-wal', '/diensten/zelf-werken', '/over-ons', '/verkoop', '/contact', '/faq', '/kraanafspraak', '/voorwaarden', '/privacy', '/cookies'];
  for (const route of (cmsRetake ? ['','/verkoop'] : routes)) { console.log('Preparing public page: /nl' + route); await ready(origin + '/nl' + route, web); }
  await ready(origin + '/nl/login?role=manager', web);
  browser = await chromium.launch({ headless: true, slowMo: 100 });
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'], recordVideo: { dir: output, size: { width: 1440, height: 1000 } } });
  await context.routeWebSocket('**/_next/webpack-hmr', socket => socket.close());
  page = await context.newPage(); page.setDefaultTimeout(30000); recording = page.video(); started = Date.now();

  await chapter('01 · Visitor website review', 'Real application and API · 14 public pages · local seeded data; content approval remains separate', async () => {
    for (const route of routes) { await visit('/nl' + route); await expect(page.locator('main h1')).toHaveCount(1); await scrollPage(); }
    await visit('/nl'); await page.locator('header').getByRole('link', { name: nl.nav.services, exact: true }).hover(); await pause(3500);
    await page.mouse.move(700, 650); await click(page.locator('[data-cms-key="home.hero.cta_primary.label"]').locator('..'));
    await expect(page).toHaveURL(/\/nl\/verkoop$/); await pause(2000);
  });

  await chapter('02 · Desktop, tablet and mobile', '1440px desktop · 768px tablet · 390px mobile · actual navigation and services', async () => {
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      for (const route of ['/nl', '/nl/diensten/winterstalling', '/nl/contact']) { await visit(route); await scrollPage();
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw new Error('Horizontal overflow at ' + width + 'px on ' + route);
      }
    }
    await visit('/nl'); await click(page.getByRole('button', { name: nl.header.mainMenu, exact: true }));
    await pause(2000); await click(page.locator('header').getByRole('link', { name: nl.nav.contact, exact: true }).first());
    await expect(page).toHaveURL(/\/nl\/contact$/);
  });

  await chapter('03 · Real mobile enquiry and rendered email', 'Actual database save and log mail · intended recipient shown · external inbox delivery NOT verified', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await visit('/nl/contact');
    const form = page.locator('form').filter({ has: page.locator('textarea') });
    await form.getByLabel(nl.contactPage.fName, { exact: true }).fill('Video 01 acceptance test');
    await form.getByLabel(nl.contactPage.fEmail, { exact: true }).fill('video01@example.invalid');
    await click(form.getByLabel(nl.contactPage.fTopic, { exact: true }));
    await click(page.locator('[role="option"][data-option-value="algemeen"]'));
    await form.getByLabel(nl.contactPage.fMessage, { exact: true }).pressSequentially('VIDEO 01: Local website enquiry test. Please disregard; no booking is requested.', { delay: 28 });
    await pause(2500); const received = page.waitForResponse(r => r.url().endsWith('/api/v1/contact') && r.request().method() === 'POST');
    await click(form.getByRole('button', { name: nl.contactPage.fSubmit, exact: true }));
    if ((await received).status() !== 201) throw new Error('Local enquiry was not accepted.');
    await expect(page.getByText(nl.contactPage.fSent, { exact: true })).toBeVisible(); await pause(5000);
    run('php', ['scripts/video01-fixtures.php', 'mail'], backend, 'mail-proof.log');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(pathToFileURL(path.join(output, 'local-enquiry-email.html')).href); await pause(5000); await scrollPage();
  });

  await chapter('04 · Public NL, EN, DE and FR', 'Localized home, service and contact pages · same application · language routes visible in captions/evidence', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const locale of ['nl', 'en', 'de', 'fr']) for (const route of ['', '/diensten/winterstalling', '/contact']) {
      await visit('/' + locale + route); await expect(page.locator('html')).toHaveAttribute('lang', locale); await scrollPage();
    }
  });

  await chapter('05 · Actual Super Admin login', 'Temporary account in isolated SQLite · password remains masked · existing public website enters edit mode', async () => {
    await visit('/nl/login?role=manager&returnTo=%2Fnl%2Fadmin');
    await page.locator('#email').pressSequentially('video01-admin@example.test', { delay: 35 });
    await page.locator('#password').fill(password); await pause(2000);
    const login = page.waitForResponse(r => r.url().endsWith('/auth/login') && r.request().method() === 'POST');
    await click(page.locator('form').getByRole('button', { name: nl.login.submit, exact: true }));
    if (!(await login).ok()) throw new Error('Super Admin login failed.');
    await visit('/nl'); await expect(page.locator('[data-cms-toggle]')).toBeVisible(); await editing();
    await page.locator('[data-cms-block="home.werf.p1"]').scrollIntoViewIfNeeded(); await pause(4000);
  });

  let demoHtml;
  await chapter('06 · Word-like inline editor, paste, formatting and cancel', 'Existing paragraph · H2/H3/H4, bold, italic, lists, hyperlink, undo/redo · Word-style clipboard markup is cleaned', async () => {
    const dialog = await openParagraph(), input = dialog.locator('[data-cms-input]');
    await pause(3000); await input.fill('Bootonderhoud');
    for (const heading of ['H2', 'H3', 'H4']) { await input.press('ControlOrMeta+A'); await click(dialog.getByRole('button', { name: heading, exact: true })); await pause(1200); }
    for (const label of ['Vet', 'Cursief', '• Lijst', '1. Lijst', '↶', '↷', 'Opmaak wissen']) { await input.press('ControlOrMeta+A'); await click(dialog.getByRole('button', { name: label, exact: true })); }
    const text = 'Bootonderhoud op onze werf\nOnze werf bied ruimte voor onderhoud aan uw boot. Onze kraan heeft een capaciteit tot 30 ton. Neem contact op voor een afspraak.\nU kunt zelf onderhoud uitvoeren.';
    await input.press('ControlOrMeta+A');
    await page.evaluate(async text => { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type:'text/plain' }),
      'text/html': new Blob(['<p class="MsoNormal" style="font-size:48pt;color:red;font-family:Comic Sans MS">'+text+'</p>'], {type:'text/html'}) })]); }, text);
    await input.press('ControlOrMeta+V'); await pause(3000);
    await input.press('ControlOrMeta+Home'); await input.press('Shift+End'); await click(dialog.getByRole('button', { name: 'H2', exact: true }));
    await selectText(input, '30 ton'); await click(dialog.getByRole('button', { name: 'Vet', exact: true }));
    await selectText(input, 'Neem contact op'); await click(dialog.getByRole('button', { name: 'Link', exact: true }));
    await dialog.getByRole('textbox', { name: 'Linkadres' }).fill('/nl/contact');
    await click(dialog.getByRole('button', { name: 'Toepassen', exact: true }));
    await input.press('ControlOrMeta+End'); await input.press('Home'); await input.press('Shift+End');
    await click(dialog.getByRole('button', { name: '• Lijst', exact: true }));
    await expect(input.locator('h2')).toHaveText('Bootonderhoud op onze werf');
    await expect(input.locator('a')).toHaveAttribute('href', '/nl/contact');
    demoHtml = await input.innerHTML(); report.demoOriginal = demoHtml;
    await click(dialog.getByRole('button', { name: 'Voorbeeld', exact: true })); await pause(4000);
    await discard(dialog); await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-cms-key="home.werf.p1"]')).toHaveText(seeded.originals['nl-NL']); await pause(3000);
    await editing(); const again = await openParagraph();
    // Paste the prepared rich draft through the editor clipboard, then format it
    // using the actual editor transaction API through its normal paste handler.
    await again.locator('[data-cms-input]').fill('Onze werf bied ruimte voor onderhoud aan uw boot. Onze kraan heeft een capaciteit tot 30 ton. Neem contact op voor een afspraak.');
  });

  await chapter('07 · Writing controls and previously saved AI examples', 'No fresh AI requests · five agreed actions shown in the real editor; saved prior results are explicitly archival evidence', async () => {
    let dialog=page.getByRole('dialog');
    if(!await dialog.count()){await visit('/nl');await editing();dialog=await openParagraph();}
    await click(dialog.getByRole('button',{name:/Verbeter met ChatGPT/})); await pause(7000);
    for(const label of ['Maak tekst beter','Spelling controleren','Maak korter','Maak langer','Herschrijven'])
      await expect(dialog.getByRole('button',{name:new RegExp(label)})).toBeVisible();
    if(localReverification){
      await expect(dialog.getByRole('button',{name:/Maak tekst netjes/})).toBeVisible();
      await expect(dialog.getByRole('button',{name:/SEO verbeteren/})).toBeVisible();
      await discard(dialog);report.liveAiStatus='BLOCKED: user instruction excludes live provider requests.';
      await evidence('Seven writing actions — live generation BLOCKED','Implemented controls: Improve writing; Spelling and grammar; Shorter; Longer; Rewrite; Structure Text; SEO Improve.\nNo new AI provider request was made. Apply/Retry/Cancel are covered by isolated browser regression, not by a live-provider success claim.','local-ai-scope.html');
      return;
    }
    await discard(dialog);
    const saved=JSON.parse(fs.readFileSync(path.join(frontend,'artifacts/website-acceptance/writing-provider.json')));
    report.savedAiEvidence={source:'Earlier saved writing-provider.json; no new provider requests',actions:Object.keys(saved.actions)};
    const body='PREVIOUSLY SAVED PROVIDER RESULTS — NOT GENERATED DURING THIS RECORDING\n\n'+Object.entries(saved.actions)
      .map(([action,result])=>action.toUpperCase()+'\nOriginal: '+saved.original.replace(/<[^>]*>/g,' ')+'\nSaved result: '+result.suggestion.text.replace(/<[^>]*>/g,' ')).join('\n\n');
    await evidence('Five writing actions — saved prior examples',body,'saved-ai-examples.html');
  });

  await chapter('08 · Local AI-unavailable error handling', 'External AI is disabled for the entire recording · local HTTP 503 before provider contact · original text remains editable', async () => {
    await visit('/nl');await editing();const dialog=await openParagraph();
    const input = dialog.locator('[data-cms-input]'); const original = await input.innerHTML();
    await click(dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }));
    const pending = page.waitForResponse(r => r.url().endsWith('/admin/cms/improve') && r.request().method() === 'POST');
    await click(dialog.getByRole('button', { name: /Maak tekst beter/ }));
    if ((await pending).status() !== 503) throw new Error('Expected a controlled 503 AI failure.');
    await expect(dialog.getByRole('alert')).toBeVisible(); await expect(input).toHaveJSProperty('innerHTML', original); await pause(5500);
    await input.press('End'); await input.pressSequentially(' ', {delay:100}); await input.press('Backspace'); await pause(1500);
  });

  await chapter('09 · Saved translation review, Save Draft and Publish', 'Previously saved EN/DE/FR copies entered through the real editor · no new translation requests · draft/public separation and refresh', async () => {
    if(!await page.getByRole('dialog').count()){await visit('/nl');await editing();await openParagraph();}
    const dialog = page.getByRole('dialog'), input = dialog.locator('[data-cms-input]');
    const prior=localReverification?{original:'<h2>Boot kranen</h2><p>Onze kraan heeft een capaciteit tot <strong>30 ton</strong>. <a href="/nl/contact">Neem contact op</a> voor een afspraak.</p>',translation:{translations:{
      'en-GB':'<h2>Boat lifting</h2><p>Our crane has a capacity of up to <strong>30 tonnes</strong>. <a href="/en/contact">Contact us</a> to arrange an appointment.</p>',
      'de-DE':'<h2>Boot kranen</h2><p>Unser Kran hat eine Tragfähigkeit von bis zu <strong>30 Tonnen</strong>. <a href="/de/contact">Kontaktieren Sie uns</a> für einen Termin.</p>',
      'fr-FR':'<h2>Levage de bateaux</h2><p>Notre grue a une capacité maximale de <strong>30 tonnes</strong>. <a href="/fr/contact">Contactez-nous</a> pour prendre rendez-vous.</p>',
    }}}:JSON.parse(fs.readFileSync(path.join(frontend,'artifacts/website-acceptance/writing-provider.json')));
    await fillPreparedTranslation(dialog,prior.original);
    await dialog.getByLabel('Vertalen naar andere talen', {exact:true}).check();
    for (const tag of ['EN','DE','FR']) await dialog.getByRole('checkbox', {name:tag+' (bestaand)',exact:true}).check();
    await pause(4000); await dialog.getByLabel(/^Vertalen naar andere talen/).uncheck();
    for(const [label,tag] of [['EN','en-GB'],['DE','de-DE'],['FR','fr-FR']]){
      await click(dialog.getByRole('tab',{name:label,exact:true}));await fillPreparedTranslation(dialog,prior.translation.translations[tag]);await pause(2500);
    }
    report.translations={source:localReverification?'Manually prepared review copies; no fresh AI request':'Previously saved provider translations, entered locally; no fresh requests',values:prior.translation.translations};
    for (const tag of ['EN','DE','FR','NL']) { await click(dialog.getByRole('tab',{name:tag,exact:true})); await pause(3500); }
    report.publishedHtml = await input.innerHTML();
    await click(dialog.getByRole('button',{name:'Voorbeeld',exact:true})); await pause(4000);
    await click(dialog.locator('[data-cms-save-draft]')); await expect(dialog).toHaveCount(0);
    await page.reload({waitUntil:'domcontentloaded'}); await expect(page.locator('[data-cms-key="home.werf.p1"]')).toHaveText(seeded.originals['nl-NL']); await pause(4000);
    await editing(); const draftDialog = await openParagraph(); await pause(2500);
    await click(draftDialog.locator('[data-cms-publish]')); await expect(draftDialog).toHaveCount(0);
    await page.reload({waitUntil:'domcontentloaded'}); await expect(page.locator('[data-cms-key="home.werf.p1"] h2')).toBeVisible(); await pause(4000);
    for (const locale of ['en','de','fr','nl']) { await visit('/'+locale); await page.locator('[data-cms-key="home.werf.p1"]').scrollIntoViewIfNeeded(); await pause(3500); }
    const current = await admin('GET','content-blocks/home.werf.p1');
    if (Object.keys(current.published_value_by_locale).length !== 4) throw new Error('Four published locales were not retained.');
  });

  await chapter('10 · Replace image, ALT texts and restore version', 'Real upload and image processing · per-language ALT · save and refresh · restore original image version', async () => {
    await visit('/nl'); await editing(); const block = page.locator('[data-cms-block="home.hero.image"]');
    await click(block.locator('[data-cms-edit]')); let dialog = page.getByRole('dialog');
    await dialog.getByLabel(nl.cms.altText+' NL',{exact:true}).fill('Cancelled ALT demonstration');
    await click(dialog.getByRole('button',{name:nl.cms.cancel,exact:true}));
    await page.reload({waitUntil:'domcontentloaded'}); await expect(block.locator('img')).not.toHaveAttribute('alt','Cancelled ALT demonstration');
    await editing(); await click(block.locator('[data-cms-edit]')); dialog=page.getByRole('dialog');
    await dialog.locator('input[type=file]').first().setInputFiles(path.join(frontend,'public/img/krek/werf-hero.webp'));
    for (const [tag,alt] of [['NL','Werf van Krekelberg Nautic'],['EN','Krekelberg Nautic boatyard'],['DE','Bootswerft Krekelberg Nautic'],['FR','Chantier naval Krekelberg Nautic']]) {
      await click(dialog.getByRole('tab',{name:tag,exact:true})); await dialog.getByLabel(nl.cms.altText+' '+tag,{exact:true}).fill(alt); await pause(1000);
    }
    await click(dialog.getByRole('tab',{name:'NL',exact:true})); await pause(3500);
    const uploadPending=localReverification?page.waitForResponse(r=>r.url().endsWith('/media-blocks/home.hero.image/process')&&r.request().method()==='POST',{timeout:180000}):null;
    await click(dialog.getByRole('button',{name:nl.cms.save,exact:true}));
    if(uploadPending){const response=await uploadPending;const headers=response.request().headers();report.imageUploadAuthentication={status:response.status(),bearerHeaderPresent:headers.authorization?.startsWith('Bearer ')===true,multipartBoundaryPresent:headers['content-type']?.includes('multipart/form-data; boundary=')===true};if(!response.ok()||!report.imageUploadAuthentication.bearerHeaderPresent||!report.imageUploadAuthentication.multipartBoundaryPresent)throw Error('Authenticated multipart upload failed.');}
    await expect(dialog).toHaveCount(0,{timeout:180000});
    await page.reload({waitUntil:'domcontentloaded'}); await expect(block.locator('img')).toHaveAttribute('alt','Werf van Krekelberg Nautic'); await pause(4000);
    await editing(); await click(block.locator('[data-cms-edit]')); dialog=page.getByRole('dialog');
    await dialog.getByLabel(nl.cms.previousVersion,{exact:true}).selectOption('1'); await pause(2000);
    await click(dialog.getByRole('button',{name:nl.cms.restoreVersion,exact:true})); await expect(dialog).toHaveCount(0,{timeout:60000});
    await page.reload({waitUntil:'domcontentloaded'}); await expect(block.locator('img')).toHaveAttribute('alt','Krekelberg Nautic jachtwerf'); await pause(4000);
    await visit('/nl/verkoop'); await editing(); await page.locator('[data-cms-block="verkoop.browse.image"]').scrollIntoViewIfNeeded();
    await click(page.locator('[data-cms-block="verkoop.browse.image"] [data-cms-edit]'));
    await pause(3500); await click(page.getByRole('dialog').getByRole('button',{name:nl.cms.cancel,exact:true}));
    report.galleryBoundary='Existing public image areas shown; no separate reorderable gallery manager is claimed.';
  });

  await chapter('11 · Actual SEO settings and rendered output', 'Existing SEO modal · saved title/description · canonical, hreflang and JSON-LD · local noindex intentionally retained', async () => {
    await visit('/nl'); await editing(); await click(page.getByRole('button',{name:nl.cms.seoTitle,exact:true}));
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('textbox',{name:nl.cms.metaTitle+' NL',exact:true}).fill('Krekelberg Nautic · Video 01 SEO demonstration');
    await dialog.getByRole('textbox',{name:nl.cms.metaDescription+' NL',exact:true}).fill('Local Video 01 demonstration of the existing SEO editor. This test preview is not indexed.');
    await pause(3500); await click(dialog.getByRole('button',{name:nl.cms.save,exact:true})); await expect(dialog).toHaveCount(0);
    await page.reload({waitUntil:'domcontentloaded'}); await expect(page).toHaveTitle('Krekelberg Nautic · Video 01 SEO demonstration');
    const metadata=await page.evaluate(()=>({url:location.href,title:document.title,description:document.querySelector('meta[name="description"]')?.getAttribute('content'),
      canonical:document.querySelector('link[rel="canonical"]')?.getAttribute('href'),robots:document.querySelector('meta[name="robots"]')?.getAttribute('content'),
      hreflang:[...document.querySelectorAll('link[hreflang]')].map(n=>({language:n.getAttribute('hreflang'),url:n.getAttribute('href')})),
      structuredData:[...document.querySelectorAll('script[type="application/ld+json"]')].map(n=>JSON.parse(n.textContent)),
      headings:[...document.querySelectorAll('main h1,main h2,main h3,main h4')].map(n=>({level:n.tagName,text:n.textContent.trim()})).slice(0,12)}));
    report.renderedSeo=metadata; await evidence('Rendered public SEO — actual page values',JSON.stringify(metadata,null,2),'seo-evidence.html');
    await page.goto(origin+'/robots.txt'); await pause(5000); await page.goto(origin+'/sitemap.xml'); await pause(4500);
    await admin('PATCH','seo/home',{title_by_locale:{'nl-NL':''},description_by_locale:{'nl-NL':''},robots:'index,follow'});
  });

  await chapter('12 · Logout, anonymous persistence and restoration', 'End the actual staff session · guest cannot edit · published changes persist · restore the original public paragraph in all languages', async () => {
    await visit('/nl/admin');
    const logout=page.getByRole('button',{name:/Uitloggen/i});
    if (await logout.count()) { await click(logout.first());
      const confirmation=page.getByRole('dialog'); if (await confirmation.count()) await click(confirmation.getByRole('button',{name:/Uitloggen/i}).last());
    } else {
      const cookie=(await context.cookies(origin)).find(c=>c.name==='krek_session');
      if (cookie) { const response=await context.request.post(origin+'/api/v1/auth/logout',{headers:{Authorization:'Bearer '+cookie.value,Accept:'application/json'}}); if(!response.ok())throw new Error('Logout API failed.'); }
    }
    await context.clearCookies(); await page.evaluate(()=>{localStorage.removeItem('krek_session');sessionStorage.clear();});
    await visit('/nl'); await expect(page.locator('[data-cms-toggle]')).toHaveCount(0);
    await page.locator('[data-cms-key="home.werf.p1"]').scrollIntoViewIfNeeded(); await expect(page.locator('[data-cms-key="home.werf.p1"] h2')).toBeVisible(); await pause(5000);
    const unauthorized=await context.request.patch(origin+'/api/v1/admin/cms/content-blocks/home.werf.p1',{data:{value_by_locale:{'nl-NL':'Unauthorized video probe'}}});
    if(unauthorized.status()!==401)throw new Error('Guest write was not rejected with 401.');
    const before=await admin('GET','content-blocks/home.werf.p1');
    await admin('PATCH','content-blocks/home.werf.p1',{page:'home',type:'rich_text',expected_revision:before.cms_revision,publication:'publish',value_by_locale:seeded.originals});
    await page.reload({waitUntil:'domcontentloaded'}); await expect(page.locator('[data-cms-key="home.werf.p1"]')).toHaveText(seeded.originals['nl-NL']);
    await page.locator('[data-cms-key="home.werf.p1"]').scrollIntoViewIfNeeded(); await pause(5000);
    report.restoration='Original paragraph restored in NL/EN/DE/FR in isolated database; production database never changed.';
  });

  await chapter('13 · Acceptance boundaries and evidence', 'Local demonstrations and remaining checks are explicitly separated', async () => {
    const failures=report.chapters.filter(c=>c.status==='INCOMPLETE').map(c=>c.title+': '+c.error);
    await evidence('Video 01 — evidence and remaining acceptance checks',
      'DEMONSTRATION ENVIRONMENT\nReal local Next.js frontend → Laravel API → isolated SQLite database.\nActual Super Admin account, uploads, saves and publication.\nNo production writes and NO FRESH EXTERNAL AI REQUESTS.\nSaved AI examples and an explicitly labelled archival clip are from an earlier recording.\n\nNOT VERIFIED IN THIS VIDEO\n• Fresh AI generation: excluded at the user’s request.\n• External mailbox delivery: only real local log mail is available.\n• Production content/legal approval and old-URL/301 comparison.\n• Google Search Console and GA4: no authorized properties supplied.\n• Production Lighthouse and hosting protection.\n• A separate reorderable gallery feature is not claimed.\n\n'+
      (failures.length?'LOCAL DEMONSTRATION ITEMS REQUIRING ATTENTION\n'+failures.join('\n'):'Local chapters completed without recorded failures.')+
      '\n\nThe video is a local acceptance demonstration, not a declaration that all production acceptance requirements have passed.', 'acceptance-boundaries.html');
    await pause(7000);
  });
  report.status=report.errors.length?'LOCAL_DEMONSTRATION_INCOMPLETE':'LOCAL_DEMONSTRATION_RECORDED';
  if(localReverification){
    env.PLAYWRIGHT_BASE_URL=origin;env.CMS_CACHE_OUTPUT=path.join(output,'cache-browser.json');
    run(process.execPath,['scripts/verify-inline-cms-cache.mjs'],frontend,'cache-check.log');
    report.cache=JSON.parse(fs.readFileSync(env.CMS_CACHE_OUTPUT));persist();
    fs.copyFileSync(path.join(runtime,'production-build.log'),path.join(output,'production-build.log'));
    fs.copyFileSync(path.join(runtime,'registry-check.log'),path.join(output,'registry-check.log'));
  }
} catch(error) {
  report.errors.push({chapter:'Recording setup/runtime',message:error.message.slice(0,500)}); console.error(error.message); report.status='INCOMPLETE';
} finally {
  if(context)await context.close().catch(()=>{});
  if(recording){report.rawVideo=await recording.path(); console.log('Raw recording saved: '+report.rawVideo);}
  if(browser)await browser.close().catch(()=>{});
  if(!localReverification || !report.origin || process.env.VIDEO01_KEEP_LOCAL_RUNNING!=='1')for(const child of children.reverse())if(child.exitCode===null){child.kill('SIGTERM');child.unref();}
  report.durationSeconds=started?stamp():0; persist();
}

if(report.rawVideo && !cmsRetake){
  const time=value=>{let ms=Math.round(value*1000);const h=Math.floor(ms/3600000);ms%=3600000;const m=Math.floor(ms/60000);ms%=60000;const s=Math.floor(ms/1000);return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(ms%1000).padStart(3,'0')}`;};
  const archive=path.join(frontend,'artifacts/inline-cms-20261203/inline-cms-workflow.mp4');
  const archiveProbe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',archive],{windowsHide:true,encoding:'utf8'});
  const archiveDuration=Number(archiveProbe.stdout?.trim()) || 0;
  const insertAt=report.chapters.find(c=>c.title.startsWith('13 '))?.start;
  const useArchive=archiveDuration>0 && insertAt!==undefined;
  const timeline=report.chapters.map(c=>({...c,editedStart:c.start+(useArchive && c.start>=insertAt?archiveDuration:0),editedEnd:(c.end || report.durationSeconds)+(useArchive && c.start>=insertAt?archiveDuration:0)}));
  if(useArchive){timeline.push({title:'ARCHIVAL INSERT · previously recorded AI and CMS demonstration',detail:'Recorded earlier; no fresh AI requests are made for this Video 01 recording.',editedStart:insertAt,editedEnd:insertAt+archiveDuration});
    report.archivalInsert={source:archive,durationSeconds:archiveDuration,sha256:createHash('sha256').update(fs.readFileSync(archive)).digest('hex'),labelled:true};}
  timeline.sort((a,b)=>a.editedStart-b.editedStart);report.timelineChapters=timeline;
  const srt=timeline.map((c,i)=>`${i+1}\n${time(c.editedStart)} --> ${time(c.editedEnd)}\n${c.title}\n${c.detail}\n`).join('\n');
  fs.writeFileSync(path.join(output,'chapters.srt'),srt);
  console.log('Encoding final MP4 with chapter captions at actual playback speed…');
  const filters="subtitles=chapters.srt:force_style='FontName=Arial,FontSize=18,Outline=2,Shadow=0,MarginV=24'";
  const inputs=['-y','-i',report.rawVideo];
  if(useArchive)inputs.push('-i',archive,'-filter_complex',`[0:v]split=2[a][b];[a]trim=end=${insertAt},setpts=PTS-STARTPTS[pre];[1:v]fps=25,scale=1440:1000:force_original_aspect_ratio=decrease,pad=1440:1000:(ow-iw)/2:(oh-ih)/2,setsar=1,setpts=PTS-STARTPTS[old];[b]trim=start=${insertAt},setpts=PTS-STARTPTS[post];[pre][old][post]concat=n=3:v=1:a=0,${filters}[out]`,'-map','[out]');
  else inputs.push('-vf',filters);
  const conversion=spawnSync('ffmpeg',[...inputs,
    '-c:v','libx264','-preset','faster','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',path.join(output,'VIDEO-01-Complete-Website-Inline-CMS-Acceptance.mp4')],
    {cwd:output,windowsHide:true,encoding:'utf8',maxBuffer:16*1024*1024});
  fs.writeFileSync(path.join(output,'encoding.log'),conversion.stderr || '');
  if(conversion.status===0){report.mp4=path.join(output,'VIDEO-01-Complete-Website-Inline-CMS-Acceptance.mp4');console.log('MP4 ready: '+report.mp4);}else{report.errors.push({chapter:'MP4 encoding',message:conversion.error?.message || 'Inspect encoding.log'});report.status='INCOMPLETE';}
  persist();
}
console.log('Video 01 status: '+report.status); if(!report.rawVideo)process.exitCode=1;
