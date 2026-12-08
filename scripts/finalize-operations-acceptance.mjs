import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
if (!process.argv[2]) throw new Error('Supply the isolated employee runtime directory.');
const runtime = path.resolve(process.argv[2]);
const output = path.join(frontend, 'artifacts/operations-acceptance');
fs.mkdirSync(output, { recursive: true });
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const result = read(path.join(runtime, 'result.json'));
if (result.status !== 'PASS') throw new Error('Employee run did not pass; preserve its failure evidence.');
const browser = read(path.join(runtime, 'browser/results.json'));
if (browser.stats.expected !== 1 || browser.stats.unexpected || browser.stats.skipped || browser.stats.flaky)
  throw new Error('Recording must pass without skips or retries.');
function attachments(suites) {
  return suites.flatMap(suite => [...attachments(suite.suites ?? []), ...(suite.specs ?? []).flatMap(spec =>
    spec.tests.flatMap(test => test.results.flatMap(row => row.attachments ?? [])))]);
}
const items = attachments(browser.suites);
const evidenceItem = items.find(item => item.name === 'acceptance-evidence.json');
const evidence = evidenceItem?.body ? JSON.parse(Buffer.from(evidenceItem.body, 'base64').toString()) : read(evidenceItem.path);
const video = items.find(item => item.contentType === 'video/webm');
if (!video?.path) throw new Error('Recorded browser video missing.');
fs.copyFileSync('C:/Windows/Fonts/arial.ttf', path.join(runtime, 'qa-font.ttf'));
fs.writeFileSync(path.join(runtime, 'qa-card.txt'), [
  'KREKELBERG NAUTIC - LOCAL OPERATIONAL QA', '',
  'Real Laravel / Next application. Synthetic records.', '',
  'Recorded employee and manager journey: PASS',
  'Two independent Laravel instances - update race: PASS',
  'Backend regression: 112 tests / 1,618 assertions passed',
  'Final appointment suite: 32 tests / 341 assertions passed',
  '(Appointment coverage overlaps the broader suite.)',
  'Guarded drag browser regression: PASS',
  'TypeScript check: PASS', '',
  'PRODUCTION READY: NO',
  'Open: coordinated replanning, complete storage lifecycle,',
  'real mobile QR / PWA, external mail and notification delivery.',
  'See QA-report.md for scope, fixes and remaining checks.',
].join('\n'));
const conversion = spawnSync('ffmpeg', ['-y', '-i', video.path,
  '-f', 'lavfi', '-i', 'color=c=0x142c40:s=1440x1000:r=15:d=10',
  '-filter_complex', '[0:v]fps=15,setsar=1,format=yuv420p[v];[1:v]drawtext=fontfile=qa-font.ttf:textfile=qa-card.txt:fontsize=32:fontcolor=white:x=70:y=70:line_spacing=18,setsar=1,format=yuv420p[qa];[v][qa]concat=n=2:v=1:a=0[out]',
  '-map', '[out]', '-an', '-r', '15', '-c:v', 'libx264',
  '-preset', 'fast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(output, 'operations-workflow.mp4')],
  { cwd: runtime, windowsHide: true, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
fs.writeFileSync(path.join(output, 'video-conversion.txt'), conversion.stderr ?? '');
if (conversion.status !== 0) throw new Error('Video conversion failed.');
fs.writeFileSync(path.join(output, 'recording-evidence.json'), JSON.stringify(evidence, null, 2));
fs.copyFileSync(path.join(runtime, 'browser/results.json'), path.join(output, 'employee-browser-results.json'));
fs.copyFileSync(path.join(runtime, 'api-race/results.json'), path.join(output, 'two-instance-race-results.json'));
fs.writeFileSync(path.join(output, 'timestamps.txt'), evidence.chapters.map(row =>
  `${Math.floor(row.elapsedSeconds / 60).toString().padStart(2, '0')}:${Math.floor(row.elapsedSeconds % 60).toString().padStart(2, '0')} ${row.title}`
).join('\n') + '\nTimes are relative to test start; the browser video may have a small startup offset.\n');
const duration = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', video.path],
  { windowsHide: true, encoding: 'utf8' });
if (duration.status === 0) {
  const seconds = Math.floor(Number(JSON.parse(duration.stdout).format.duration));
  fs.appendFileSync(path.join(output, 'timestamps.txt'),
    `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')} Automated results and production readiness (video time)\n`);
}
for (const name of ['backend-final-tests.txt', 'backend-final-junit.xml', 'appointments-final-tests.txt',
  'appointments-final-junit.xml', 'sea-lady-rescheduled.html']) {
  const source = path.join(backend, 'artifacts/operations-acceptance', name);
  if (fs.existsSync(source)) fs.copyFileSync(source, path.join(output, name));
}
for (const name of ['operations-types.txt', 'operations-board-browser.txt'])
  fs.copyFileSync(path.join(frontend, 'artifacts', name), path.join(output, name));
const catalog = read(path.join(backend, 'resources/quality/journeys.json'));
const cases = catalog.cases.filter(item => ['10', '11', '12', '13', '14', '15', '16', '22', '24', '27', '29', '30'].includes(item.id));
fs.writeFileSync(path.join(output, 'original-checks.json'), JSON.stringify({ source: catalog.source,
  note: 'Original definitions preserved. Local test passes do not establish staging acceptance.', cases }, null, 2));
fs.copyFileSync(path.join(backend, 'docs/operations-final-acceptance-20261204.md'), path.join(output, 'QA-report.md'));
fs.writeFileSync(path.join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Krekelberg operations verification</title><style>
body{font:16px/1.6 system-ui;max-width:1100px;margin:32px auto;padding:0 20px;background:#f2f5f8;color:#142c40}
video{width:100%;background:#142c40}aside{padding:20px;background:#142c40;color:white}a{color:#175b9b}li{margin:8px 0}
</style><h1>Kanban, crane planning, storage & employee operations</h1>
<p>4 December 2026 · real local Laravel/Next application · synthetic test records</p>
<aside><strong>Production ready: NO.</strong> The recorded local journey passed. Full operational acceptance remains open.</aside>
<h2>Workflow recording</h2><video controls preload="metadata" src="operations-workflow.mp4"></video>
<p><a href="timestamps.txt">Chapter timestamps</a> · <a href="recording-evidence.json">Recorded assertions</a> · <a href="QA-report.md">Fixes and blockers</a></p>
<h2>Kanban</h2><p>Employee drag transitions and saved reload; manager column rename, refresh and restoration. Stale update handling has a separate Chromium regression.</p>
<h2>Crane planning</h2><p>Final API regressions include the configured 30 + 30 minute booking, Sea Lady rescheduling and tracked email deduplication. Coordinated linked-task rescheduling is not complete.</p>
<p><a href="sea-lady-rescheduled.html">Actual rendered Sea Lady email (local evidence)</a></p>
<h2>Storage</h2><p>The recorded yard movements retain the existing active contract. The full winter-to-launch and bok-release lifecycle is unverified.</p>
<h2>Employee operations</h2><p>Separate employee session, mobile viewport, five physical-confirmation UI actions, history and replay checks. No real camera scan, physical movement or external notification delivery is claimed.</p>
<h2>Automated results</h2><ul>
<li><a href="backend-final-tests.txt">Broader backend suite: 112 passed / 1,618 assertions</a></li>
<li><a href="appointments-final-tests.txt">Final appointment suite: 32 passed / 341 assertions (overlapping coverage)</a></li>
<li><a href="employee-browser-results.json">Recorded live browser: 1 passed</a></li>
<li><a href="two-instance-race-results.json">Two independent Laravel instances: race passed</a></li>
<li><a href="operations-board-browser.txt">Guarded drag browser regression: 1 passed</a></li>
<li><a href="operations-types.txt">TypeScript check passed</a></li></ul>
<p><a href="original-checks.json">Original operational acceptance definitions, retained without staging sign-off</a></p></html>`);
console.log('Created operations-workflow.mp4, timestamps, original checks and QA evidence in ' + output);
