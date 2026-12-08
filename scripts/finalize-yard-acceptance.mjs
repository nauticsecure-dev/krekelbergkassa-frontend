import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const [acceptanceArg, baselineArg] = process.argv.slice(2);
if (!acceptanceArg || !baselineArg) throw new Error('Supply the employee and cross-browser runtime directories.');
const acceptance = path.resolve(acceptanceArg), baseline = path.resolve(baselineArg);
const output = path.join(frontend, 'artifacts/werfcanvas-acceptance');
fs.mkdirSync(output, { recursive: true });
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const copy = (file, name) => { if (fs.existsSync(file)) fs.copyFileSync(file, path.join(output, name)); };
function files(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(folder, entry.name)) : [path.join(folder, entry.name)]);
}
function attachments(suites) {
  return suites.flatMap(suite => [...attachments(suite.suites ?? []), ...(suite.specs ?? []).flatMap(spec => spec.tests.flatMap(test => test.results.flatMap(result => result.attachments ?? [])))]);
}
const acceptanceResult = json(path.join(acceptance, 'result.json'));
const baselineResult = json(path.join(baseline, 'result.json'));
const persisted = spawnSync('php', [path.join(backend, 'scripts/verify-yard-acceptance.php'), acceptance], { windowsHide: true, encoding: 'utf8' });
fs.writeFileSync(path.join(output, 'persisted-state.json'), persisted.stdout || JSON.stringify({ status: 'FAIL', error: 'Read-only state verification failed.' }));
const browserReport = json(path.join(acceptance, 'browser/results.json'));
const evidenceAttachment = attachments(browserReport.suites).find(item => item.name === 'acceptance-evidence.json');
let evidence;
if (evidenceAttachment?.body) evidence = JSON.parse(Buffer.from(evidenceAttachment.body, 'base64').toString());
else if (evidenceAttachment?.path) evidence = json(evidenceAttachment.path);
const video = files(path.join(acceptance, 'browser/artifacts')).find(file => file.endsWith('.webm'));
const videoOutput = path.join(output, 'local-employee-acceptance.mp4');
let videoProduced = !!video && fs.existsSync(videoOutput) && fs.statSync(videoOutput).mtimeMs >= fs.statSync(video).mtimeMs && fs.statSync(videoOutput).size > 0;
if (video && !videoProduced) {
  const result = spawnSync('ffmpeg', ['-y', '-i', video, '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoOutput],
    { windowsHide: true, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  fs.writeFileSync(path.join(output, 'video-conversion.txt'), result.stderr ?? '');
  videoProduced = result.status === 0;
}
const catalog = json(path.join(backend, 'resources/quality/journeys.json'));
const journeys = (Array.isArray(catalog) ? catalog : catalog.cases).filter(item => ['26', '27', '28', '29', '30'].includes(String(item.id)));
const boundaries = {
  26: 'Local API movement, collision, calibration governance and history regressions; deployed yard and real provider journey unverified.',
  27: 'Local API planning, resource conflicts, dependencies, teams and daily-plan regressions; representative deployed roster unverified.',
  28: 'Fake-provider Laravel tests cover upload, resume, retries, masks and privacy. Real inference, accuracy, five-photo benchmark and publication unverified.',
  29: 'Local cross-browser save, race and history; viewport contracts; five-yacht employee recording. Original staging workspace journey unverified.',
  30: 'Local API board, service plan, storage termination and finance regressions; real payment/refund and WebSocket acceptance unverified.',
};
const ledger = journeys.flatMap(journey => journey.assertions.map(check => ({
  ...check, journey: journey.id, journeyTitle: journey.title, requiredEnvironment: journey.required_environment,
  acceptanceStatus: 'BLOCKED', localEvidenceBoundary: boundaries[journey.id],
  reason: 'Original staging acceptance requires evidence beyond this isolated local run. No assertion was removed or promoted from fixture coverage.',
})));
const csv = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
fs.writeFileSync(path.join(output, 'original-checks.csv'), ['id,journey,status,description,local_evidence_boundary', ...ledger.map(row =>
  [row.id, row.journeyTitle, row.acceptanceStatus, row.description, row.localEvidenceBoundary].map(csv).join(','))].join('\n'));
fs.writeFileSync(path.join(output, 'original-checks.json'), JSON.stringify(ledger, null, 2));
for (const name of ['backend-tests.txt', 'backend-junit.xml', 'backend-initial-failures.txt', 'capacity-junit.xml', 'local-integrations.json', 'types.txt', 'contracts.txt', 'ui-results.json', 'ui-tests.txt']) {
  copy(path.join(backend, 'artifacts/werfcanvas-acceptance', name), name);
}
copy(path.join(acceptance, 'browser/results.json'), 'employee-browser-results.json');
copy(path.join(acceptance, 'browser-save.log'), 'employee-browser-tests.txt');
copy(path.join(baseline, 'browser/results.json'), 'cross-browser-results.json');
copy(path.join(baseline, 'api-race/results.json'), 'api-race-results.json');
copy(path.join(baseline, 'browser-save.log'), 'cross-browser-tests.txt');
for (const file of files(path.join(acceptance, 'browser/artifacts')).filter(file => file.endsWith('.png'))) copy(file, path.basename(file));
const blockers = [
  'Local NodeODX URL/token, inference runtime, model checkpoint/digest and model manifest are not configured; no real AI task or reconstruction was run.',
  'Local image inventory contains one UI reference screenshot and repeated 200×100 test images. Five actual source photographs and an agreed labeled benchmark are absent.',
  'Surveyed yard reference and independent real-world calibration are absent. Synthetic calibration regressions do not establish physical dimensions at the yard.',
  'Configured local database was unreachable during the read-only inventory probe. Executed acceptance uses a separate disposable SQLite database.',
  'Original staging checks, representative inventory, physical employee verification, production database concurrency, external provider and WebSocket acceptance remain open.',
  'No upload destination was supplied. The MP4 and evidence are delivered locally.',
];
const uiResultsFile = path.join(output, 'ui-results.json');
const uiStats = fs.existsSync(uiResultsFile) ? json(uiResultsFile).stats : null;
const summary = { checkedAt: new Date().toISOString(), productionReady: false, environment: 'isolated local Laravel + Next; synthetic data',
  employeeRun: acceptanceResult.status, crossBrowserRun: baselineResult.status, persistedState: persisted.status === 0 ? 'PASS' : 'FAIL', videoProduced, originalAssertions: ledger.length,
  fixtureBrowserStats: uiStats,
  originalStagingAssertionsPassed: 0, originalStagingAssertionsBlocked: ledger.length, evidence: evidence ?? null, blockers,
  fixes: ['Enforce configured location boat-count and area capacity for physical moves and plans.',
    'Reserve planned destination capacity without releasing the actual location; deduplicate canonical and canvas assignments.',
    'Prevent safety approval from bypassing capacity limits; preserve explicit diagnostics.',
    'Add repeatable five-yacht employee acceptance, inventory timings, optional video and read-only integration inventory.'] };
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(output, 'issues.json'), JSON.stringify([
  { issue: 'Initial broad test selection exhausted PHP memory', rootCause: 'A method-name filter also selected unrelated image tests under the host 128 MiB PHP limit.',
    fix: 'Select the relevant test classes explicitly and run the focused suite with a 512 MiB process limit.', retest: '79 focused tests / 1280 assertions pass; original broad attempt is not claimed as a pass.' },
  { issue: 'Canvas ignored configured location capacity', rootCause: 'Geometry checks covered collisions and blocked locations but did not consult capacity_boats or capacity_area_m2.',
    fix: 'Check distinct canonical/canvas assignments and active movement reservations; reject count/area overflow and unknown area dimensions without safety override.',
    retest: '79 focused Laravel tests / 1280 assertions pass, including two new capacity regressions.' },
  { issue: 'Crane notification tests failed in the initial run', rootCause: 'Restricted Windows user could not replace previously compiled Blade views in the shared cache.',
    fix: 'Use a fresh writable VIEW_COMPILED_PATH for this test run; preserve the original error log.', retest: 'All crane and yard regressions pass.', evidence: 'backend-initial-failures.txt' },
  { issue: 'First employee recording used an incorrect search assertion', rootCause: 'Search results do not hide unrelated boats on the map.',
    fix: 'Measure search results separately and use explicit zone filters for inventory rendering counts.', evidence: 'backend/storage/yard-local-vYcPDD' },
  { issue: 'Second recording waited for a collapsed filter', rootCause: '1440px viewport places the zone selector in a collapsed menu.',
    fix: 'Use a 1680px desktop recording viewport and a 30-second action timeout.', evidence: 'backend/storage/yard-local-rBYJBz' },
  { issue: 'Third recording retained the previous sample zone', rootCause: 'The next search correctly combined with the preceding zone filter and returned no matches.',
    fix: 'Clear the zone between independent samples.', retest: 'Five-yacht employee recording passes without retries or skips.', evidence: 'backend/storage/yard-local-T5qBMv' },
], null, 2));
fs.writeFileSync(path.join(output, 'reproduce.txt'), `Run from the frontend directory with matching installed Playwright browsers:\n\nnpm run test:werfcanvas:local\nnpm run test:werfcanvas:acceptance\nnode scripts/finalize-yard-acceptance.mjs <employee-runtime-directory> <cross-browser-runtime-directory>\n\nBackend, from its checkout, with a fresh writable VIEW_COMPILED_PATH:\nphp -d memory_limit=512M vendor/phpunit/phpunit/phpunit --filter="YardCanvasTest|YardPhotoSessionTest|YardPhotoCorsTest|NodeOdxClientTest|YardMapMathTest|CraneRequestFlowTest|StallingContractEditAuditTest" --log-junit artifacts/werfcanvas-acceptance/backend-junit.xml\n\nRead-only capability inventory:\nphp scripts/check-yard-integrations.php\n\nFrontend verification:\nnpm run check:types\nnode scripts/test-cross-browser.mjs --config=playwright.werfcanvas.config.ts\nnode node_modules/@playwright/test/cli.js test --config=playwright.contracts.config.ts tests/contracts/yard-viewport.spec.ts tests/contracts/werfcanvas-performance.spec.ts\n\nThe video records synthetic local application operations. Real AI, surveyed yard and physical employee acceptance remain blocked. No production data or provider transactions were changed.\n`);
const checksText = fs.existsSync(path.join(output, 'backend-tests.txt')) ? fs.readFileSync(path.join(output, 'backend-tests.txt'), 'utf8') : 'Backend results unavailable.';
const timestamps = evidence?.chapters ?? [];
fs.writeFileSync(path.join(output, 'timestamps.txt'), timestamps.map(row => `${Math.floor(row.elapsedSeconds / 60).toString().padStart(2, '0')}:${Math.floor(row.elapsedSeconds % 60).toString().padStart(2, '0')} ${row.title}`).join('\n') + '\nChapter times are relative to the test start; the browser video may include a short startup offset.\n');
fs.writeFileSync(path.join(output, 'acceptance-report.html'), `<!doctype html><meta charset="utf-8"><title>Werfcanvas local acceptance</title>
<style>body{font:16px/1.6 system-ui;background:#f4f6f8;color:#142c40;max-width:1120px;margin:40px auto;padding:0 24px}table{border-collapse:collapse;width:100%;background:white}td,th{padding:10px;text-align:left;border-bottom:1px solid #ddd}pre{background:white;padding:20px;white-space:pre-wrap}aside{background:#142c40;color:white;padding:24px}video{width:100%}</style>
<h1>Werfcanvas, AI, Kanban, planning, storage and employee acceptance</h1><p>4 December 2026 · isolated local application · synthetic yachts and employees</p>
<aside><strong>Production ready: NO. Full acceptance remains open.</strong><br>Executed local tests establish only the boundaries below. All ${ledger.length} original staging assertions are preserved.</aside>
<h2>Local results</h2><p>Cross-browser run: ${escape(baselineResult.status)}. Five-yacht employee run: ${escape(acceptanceResult.status)}.</p><pre>${escape(checksText)}</pre>
<p>Broader fixture browser run: ${escape(uiStats ? JSON.stringify(uiStats) : 'not yet finalized')}.</p>
${uiStats?.skipped ? '<p>Touch injection cases are explicitly skipped on WebKit and Firefox because they require Chromium CDP. Desktop recovery runs on every engine; Chromium executes the touch cases. These skips are retained in the JSON report.</p>' : ''}
<p>See <a href="ui-tests.txt">frontend fixture browser results</a>, <a href="types.txt">TypeScript</a>, <a href="contracts.txt">viewport contracts</a>, <a href="local-integrations.json">local capability inventory</a>, <a href="summary.json">machine-readable summary</a> and <a href="original-checks.csv">every original acceptance check</a>.</p>
<p><a href="issues.json">Issues, root causes, fixes and retests</a> · <a href="timestamps.txt">Recording timestamps</a> · <a href="persisted-state.json">Independent persisted-state check</a> · <a href="reproduce.txt">Reproduction commands</a></p>
<h2>Recorded local actions</h2><p>Office setup uses real Laravel API requests; employee acceptance, start and completion use the real mobile UI. No physical yacht movement or AI inference is asserted.</p>
${videoProduced ? '<video controls src="local-employee-acceptance.mp4"></video>' : '<p>No usable video was produced.</p>'}
<table><tr><th>Seconds</th><th>Observed chapter</th></tr>${timestamps.map(row => `<tr><td>${row.elapsedSeconds.toFixed(1)}</td><td>${escape(row.title)}</td></tr>`).join('')}</table>
<h2>Measured local inventory samples</h2><p>Real API search and zone-filtered subsets of a synthetic 250-yacht yard. These are local rendering samples, not production loading or usability certification.</p><pre>${escape(JSON.stringify(evidence?.timings ?? [], null, 2))}</pre>
<h2>Fixes and regression evidence</h2><ul>${summary.fixes.map(item => `<li>${escape(item)}</li>`).join('')}</ul>
<p>The initial crane notification failures came from shared Blade cache access errors. Rerunning with a fresh writable cache passed. The first recording used an incorrect search-as-map-filter assertion; the retake uses explicit zone filters. Failed-attempt evidence remains in its original runtime directory.</p>
<h2>Remaining blockers</h2><ul>${blockers.map(item => `<li>${escape(item)}</li>`).join('')}</ul>
<h2>Original journeys</h2><table><tr><th>Journey</th><th>Retained checks</th><th>Acceptance</th></tr>${journeys.map(item => `<tr><td>${escape(item.title)}</td><td>${item.assertions.length}</td><td>BLOCKED for staging</td></tr>`).join('')}</table>`);
console.log(JSON.stringify({ output, employeeRun: summary.employeeRun, crossBrowserRun: summary.crossBrowserRun, originalAssertions: ledger.length, videoProduced }));
const sources = [
  [backend, 'app/Services/Yard/YardGeometry.php'], [backend, 'app/Http/Controllers/Api/V1/Admin/YardMapGovernanceController.php'],
  [backend, 'tests/Feature/Boats/YardCanvasTest.php'], [backend, 'scripts/seed-yard-local.php'], [backend, 'scripts/check-yard-integrations.php'], [backend, 'scripts/verify-yard-acceptance.php'],
  [frontend, 'scripts/test-yard-local.mjs'], [frontend, 'scripts/finalize-yard-acceptance.mjs'], [frontend, 'tests/browser/werfcanvas-live-acceptance.spec.ts'],
  [frontend, 'playwright.werfcanvas-live.config.ts'], [frontend, 'tests/README.md'],
];
for (const [root, relative] of sources) {
  const destination = path.join(output, 'fixes', path.basename(root), relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, relative), destination);
}
