import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(root, '../krekelbergkassa-backend');
const output = path.join(root, 'artifacts/services-acceptance');
const evidence = JSON.parse(fs.readFileSync(path.join(output, 'evidence.json')));
if (evidence.status === 'RUNNING') throw new Error('Finish the live recording before finalizing');
const source = JSON.parse(fs.readFileSync(path.join(backend, 'storage/logs/retained-tariff-comparison.json')));
const read = file => fs.readFileSync(file, 'utf8');
const backendText = read(path.join(backend, 'storage/logs/services-acceptance-tests.txt'));
const browserText = read(path.join(root, 'artifacts/services-browser-tests.txt'));
const returningText = read(path.join(root, 'artifacts/services-final-browser-retest.txt'));
const summaries = text => text.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).filter(line => /Tests:|Duration:|\d+ passed/.test(line)).map(line => line.trim()).join('\n');
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const money = cents => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }).format(cents / 100);
const blockers = [
  ...evidence.chapters.filter(row => row.status !== 'PASS').map(row => 'Live recording unresolved: ' + row.title + '. See recording failure details; fixture/API checks are narrower evidence.'),
  'Current business approval of tariffs, inclusion terms and four-language source copy is not established; the user authorized retained/synthetic test data.',
  'A complete customer quotation send/accept/reject/convert journey was not demonstrated by the inspected implementation.',
  'Adding/removing services on an existing reservation before approval has no existing controller endpoint or demonstrated Admin flow.',
  'Independent production-equivalent workers and MySQL concurrency remain unverified; local HTTP retries run through a serialized PHP server.',
  'External inbox delivery and live financial transactions were intentionally excluded. Emails shown are actual local transport captures.',
  'The 24 main service-page visits do not constitute a complete content audit of every additional dynamic service page or extra.',
];
const html = `<!doctype html><meta charset="utf-8"><title>Services acceptance evidence</title><style>
body{margin:0;background:#f8f6f1;color:#11283d;font:18px/1.5 system-ui}main{max-width:1140px;margin:auto;padding:40px}h1{font-size:38px;margin:0}h2{margin-top:44px}aside{padding:20px;background:#11283d;color:white;border-left:6px solid #bc8a24}table{width:100%;border-collapse:collapse;background:white}th,td{padding:10px 14px;border-bottom:1px solid #ddd;text-align:left}th{background:#11283d;color:white}pre{padding:18px;background:white;white-space:pre-wrap}.pass{color:#166534}.fail{color:#9f1239}li{margin:10px 0}small{color:#526475}a{color:#164a70}</style><main>
<h1>Krekelberg services acceptance</h1><p>3 December 2026 · isolated local application · synthetic customers and yachts</p>
<aside><strong>Full acceptance remains OPEN</strong><br>The executed tests and recorded chapters are evidence of their specific checks. Unverified scenarios remain listed below.</aside>
<h2>Automated pricing and reservation checks</h2><pre>${escape(summaries(backendText))}</pre>
<h2>Browser checks and returning customer retest</h2><pre>${escape(summaries(browserText))}\n${escape(summaries(returningText))}</pre><p>TypeScript: passed. Fixture browser tests intercept API responses. Live recording chapters below use real Laravel HTTP and SQLite persistence.</p>
<h2>Live visitor-to-Admin recording</h2><table><tr><th>Check</th><th>Result</th></tr>${evidence.chapters.map(row => `<tr><td>${escape(row.title)}</td><td class="${row.status === 'PASS' ? 'pass' : 'fail'}">${escape(row.status)}</td></tr>`).join('')}</table>
<p>Mobile booking: ${escape(evidence.mobileBookingSeconds)} seconds in the local development recording, including automated pauses and server compilation. This is not a production usability benchmark.</p>
<h2>104 retained source prices: expected versus actual</h2><p>Independent CSV baseline; 26 length bands × 4 services. Values below are VAT-inclusive. Source approval is not asserted. Capacity and public input limits are checked separately.</p><table><tr><th>Service</th><th>Length (cm)</th><th>Expected</th><th>Actual</th><th>Result</th></tr>${source.rows.map(row => `<tr><td>${escape(row.service)}</td><td>${row.from_cm}–${row.to_cm}</td><td>${money(row.expected_cents)}</td><td>${money(row.actual_cents)}</td><td class="${row.expected_cents === row.actual_cents ? 'pass' : 'fail'}">${row.expected_cents === row.actual_cents ? 'PASS' : 'FAIL'}</td></tr>`).join('')}</table>
<h2 id="remaining">Remaining acceptance checks</h2><ul>${blockers.map(value => `<li>${escape(value)}</li>`).join('')}</ul>
${evidence.errors.length ? `<h2>Recording failures</h2><pre>${escape(JSON.stringify(evidence.errors, null, 2))}</pre>` : ''}
<p>Navigation recording bypassed only the general API limiter inside its temporary router. Application rate-limit code remains enabled. No production writes, external email delivery or provider transactions.</p></main>`;
fs.writeFileSync(path.join(output, 'acceptance-report.html'), html);
fs.copyFileSync(path.join(backend, 'docs/services-final-acceptance-20261203.md'), path.join(output, 'acceptance-report.md'));
fs.copyFileSync(path.join(backend, 'storage/logs/retained-tariff-comparison.json'), path.join(output, 'retained-tariff-comparison.json'));
fs.copyFileSync(path.join(backend, 'storage/logs/services-acceptance-junit.xml'), path.join(output, 'backend-junit.xml'));
fs.copyFileSync(path.join(backend, 'storage/logs/services-acceptance-tests.txt'), path.join(output, 'backend-tests.txt'));
fs.copyFileSync(path.join(root, 'artifacts/services-browser-tests.txt'), path.join(output, 'browser-tests.txt'));
fs.copyFileSync(path.join(root, 'artifacts/services-final-browser-retest.txt'), path.join(output, 'browser-final-retest.txt'));
const server = http.createServer((request, response) => { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(html); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: path.join(output, 'summary-video'), size: { width: 1280, height: 900 } } });
const page = await context.newPage();
try {
  await page.goto('http://127.0.0.1:' + server.address().port); await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(output, 'automated-checks.png') });
  await page.getByRole('heading', { name: '104 retained source prices: expected versus actual', exact: true }).scrollIntoViewIfNeeded(); await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(output, 'source-price-comparison.png') });
  await page.locator('#remaining').scrollIntoViewIfNeeded(); await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(output, 'remaining-acceptance-checks.png') });
} finally { await context.close(); await browser.close(); server.close(); }
const summary = await page.video().path();
const ffmpeg = args => { const result = spawnSync('ffmpeg', ['-y', ...args], { windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }); if (result.status !== 0) throw new Error('Video assembly failed: ' + result.stderr.slice(-1000)); };
const tail = path.join(output, 'automated-evidence.mp4');
ffmpeg(['-i', summary, '-c:v', 'libx264', '-threads', '2', '-preset', 'ultrafast', '-crf', '25', '-pix_fmt', 'yuv420p', tail]);
const finalVideo = path.join(output, 'Services-Pricing-Reservations-Acceptance.mp4');
const workflow = path.join(output, 'workflow-recording.mp4');
const retake = path.join(output, 'workflow-retake.mp4');
const returningVideo = path.join(output, 'workflow-returning.mp4');
const parts = fs.existsSync(retake) ? [path.join(output, 'public-calculator-verified.mp4'), retake, ...(fs.existsSync(returningVideo) ? [returningVideo] : []), tail] : [workflow, tail];
if (!fs.existsSync(retake)) fs.copyFileSync(finalVideo, workflow);
const manifest = path.join(output, 'video-parts.txt'); fs.writeFileSync(manifest, parts.map(file => "file '" + file.replaceAll('\\', '/').replaceAll("'", "'\\''") + "'").join('\n'));
ffmpeg(['-f', 'concat', '-safe', '0', '-i', manifest, '-c', 'copy', '-movflags', '+faststart', finalVideo]);
fs.writeFileSync(path.join(output, 'delivery.json'), JSON.stringify({ status: 'FULL_ACCEPTANCE_OPEN', recordedChapterStatus: evidence.status,
  sourceRows: source.rows.length, backend: summaries(backendText), browser: summaries(browserText), returningCustomerRetest: summaries(returningText),
  blockers, videoBytes: fs.statSync(finalVideo).size }, null, 2));
console.log('Prepared report, expected/actual tariff evidence, JUnit, test logs and final MP4.');
