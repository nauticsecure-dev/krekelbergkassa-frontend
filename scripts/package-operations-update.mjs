import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const runtime = path.resolve(process.argv[2] || '');
const output = path.join(frontend, 'artifacts/operations-update-20261206');
fs.mkdirSync(output, { recursive: true });
const read = name => JSON.parse(fs.readFileSync(name, 'utf8').replace(/^\uFEFF/, ''));
const run = (exe, args, name) => {
  const result = spawnSync(exe, args, { cwd: output, windowsHide: true, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  fs.writeFileSync(path.join(output, name), (result.stdout || '') + (result.stderr || ''));
  if (result.error || result.status !== 0) throw new Error(name + ' failed');
  return result.stdout;
};
if (read(path.join(runtime, 'result.json')).status !== 'PASS') throw new Error('Fresh browser run must pass.');
const browserResults = read(path.join(runtime, 'browser/results.json'));
if (browserResults.stats.expected !== 1 || browserResults.stats.unexpected || browserResults.stats.skipped || browserResults.stats.flaky) throw new Error('Unexpected browser results.');
const attachments = suites => suites.flatMap(s => [...attachments(s.suites || []), ...(s.specs || []).flatMap(spec => spec.tests.flatMap(t => t.results.flatMap(r => r.attachments || [])))]);
const items = attachments(browserResults.suites);
const item = items.find(a => a.name === 'acceptance-evidence.json');
const evidence = item.body ? JSON.parse(Buffer.from(item.body, 'base64')) : read(item.path);
const video = items.find(a => a.contentType === 'video/webm');
if (!video?.path) throw new Error('Fresh application video missing.');
fs.copyFileSync(video.path, path.join(output, 'application-unedited.webm'));
const proof = JSON.parse(run('php', [path.join(backend, 'scripts/verify-yard-acceptance.php'), runtime], 'database-proof.txt'));
if (proof.status !== 'PASS') throw new Error('Database verification failed.');
fs.writeFileSync(path.join(output, 'database-proof.json'), JSON.stringify(proof, null, 2));
run('php', [path.join(backend, 'scripts/operations-update-record-proof.php'), runtime], 'record-ids-and-sql.json');
const recordProof = read(path.join(output, 'record-ids-and-sql.json'));
for (const [source, destination] of [
  [path.join(runtime, 'browser/results.json'), 'browser-results.json'],
  [path.join(runtime, 'api-race/results.json'), 'api-race-results.json'],
  [path.join(backend, 'artifacts/operations-acceptance/sea-lady-rescheduled.html'), 'sea-lady-rescheduled.html'],
]) fs.copyFileSync(source, path.join(output, destination));
fs.writeFileSync(path.join(output, 'recording-evidence.json'), JSON.stringify(evidence, null, 2));
const tests = read(path.join(output, 'backend-check.json'));
const xml = fs.readFileSync(path.join(output, 'backend-junit.xml'), 'utf8');
const suite = xml.match(/<testsuite\s[^>]*>/)?.[0] || '';
const attr = name => Number(suite.match(new RegExp('\\b' + name + '="([^"]+)"'))?.[1]);
const counts = { tests: attr('tests'), assertions: attr('assertions'), failures: attr('failures'), errors: attr('errors'), skipped: attr('skipped') };
const passed = tests.exitCode === 0 && counts.tests > 0 && counts.failures === 0 && counts.errors === 0 && counts.skipped === 0;
const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css = 'body{margin:0;padding:55px 65px;background:#102737;color:#f4f8fa;font:25px/1.45 Arial}h1{font-size:42px;color:#62ddd0}h2{font-size:28px}li{margin:12px 0}pre{font:21px/1.4 Consolas;white-space:pre-wrap}.tag{color:#ffcf75}small{font-size:20px;color:#b9cbd7}';
const cards = [
  ['intro', 9, '<h1>Operations workflow — after update</h1><p>6 December 2026 · fresh local Laravel / Next recording</p><p>Current yard state → employee movement confirmations → Kanban → saved board settings</p><p class="tag">Synthetic test records. Full operational acceptance remains open.</p><small>Reload waits are edited out. Unedited source, SQL, test results and local email rendering are included in the evidence folder.</small>'],
  ['proof', 14, '<h1>Read-only database verification</h1><pre>' + escape(JSON.stringify(proof, null, 2)) + '</pre><small>Queried from the same disposable database used by the fresh recording. Zero invoices cannot establish preservation of an existing paid/unpaid invoice.</small>'],
  ['ids', 15, '<h1>Recorded yachts — persisted record IDs</h1><table style="font-size:20px;border-spacing:12px 22px"><tr><th>Yacht</th><th>Canonical ID</th><th>Saved location</th></tr>' + recordProof.yachts_and_saved_locations.rows.map(r => '<tr><td>' + escape(r.name) + '</td><td>' + escape(r.yacht_id) + '</td><td>' + escape(r.location_code) + '</td></tr>').join('') + '</table><p style="font-size:20px">Retained contract: ' + escape(recordProof.same_storage_contract.rows[0].id) + '<br>Customer: ' + escape(recordProof.same_storage_contract.rows[0].customer_id) + '</p><small>Full read-only queries, task assignments and matching audit IDs: record-ids-and-sql.json</small>'],
  ['tests', 15, '<h1>Fresh focused Laravel checks</h1><h2>' + (passed ? 'PASS' : 'CHECKS REQUIRE REVIEW') + ' · ' + counts.tests + ' tests · ' + counts.assertions + ' assertions</h2><p>Focused appointment and yard regression checks.</p><ul><li>890 cm: configured 30 + 30 = 60 minutes</li><li>Sea Lady: reschedule email, retry and obsolete-message checks</li><li>Dependencies, permission checks and planned/actual locations</li></ul><small>The broader suite was interrupted without a report; no pass is claimed. These focused tests do not establish full operational acceptance.</small>'],
  ['limits', 16, '<h1>Acceptance remains incomplete</h1><ul><li>The recorded movement flow uses five yachts; it is not the requested single-yacht lifecycle.</li><li>Coordinated linked-task rescheduling and the complete winter-to-launch lifecycle remain open.</li><li>Actual camera QR scan, offline sync, two-client realtime and external received reminders/email are unverified.</li><li>Approved calibrated yard design and original T23–T25 acceptance definitions remain unresolved.</li></ul><p class="tag">This video documents the current update. It does not constitute acceptance sign-off.</p>'],
];
const recordingBrowser = await chromium.launch({ executablePath: process.env.CROSS_BROWSER_CHROMIUM_EXECUTABLE || chromium.executablePath() });
try {
  const page = await recordingBrowser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  for (const [name, , html] of cards) {
    await page.setContent('<!doctype html><meta charset="utf-8"><style>' + css + '</style>' + html);
    await page.screenshot({ path: path.join(output, name + '.png') });
  }
  await page.goto(new URL('file:///' + path.join(output, 'sea-lady-rescheduled.html').replaceAll('\\', '/')).href);
  await page.addStyleTag({ content: 'body{padding-top:65px!important}body:before{content:"ACTUAL LARAVEL MAIL RENDER — LOCAL TEST, NOT RECEIVED INBOX";position:fixed;top:0;left:0;right:0;background:#102737;color:#fff;padding:17px;font:19px Arial;z-index:99999}' });
  await page.screenshot({ path: path.join(output, 'sea-lady-email.png'), fullPage: false });
} finally { await recordingBrowser.close(); }
const encodeImage = (name, duration) => run('ffmpeg', ['-y', '-loop', '1', '-i', name + '.png', '-t', String(duration), '-vf', 'fps=15,setsar=1,format=yuv420p', '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-movflags', '+faststart', name + '.mp4'], name + '-encode.txt');
for (const [name, duration] of cards) encodeImage(name, duration);
encodeImage('sea-lady-email', 13);
const trim = 80;
// Source times were reviewed against timestamped frames; keep the useful activity
// and preserve the complete source separately instead of presenting reload waits.
const cuts = [
  { start: 80, end: 97, label: 'Populated yard and inventory filters' },
  { start: 169, end: 211, mobile: true, label: 'Employee movement confirmations — mobile viewport' },
  { start: 221, end: 230, label: 'Completed employee work' },
  { start: 262, end: 267, label: 'Saved yard state' },
  { start: 299, end: 305, label: 'Employee service board' },
  { start: 378, end: 381, label: 'Saved manager board configuration' },
];
fs.copyFileSync('C:/Windows/Fonts/arial.ttf', path.join(output, 'qa-font.ttf'));
for (const [i, cut] of cuts.entries()) {
  fs.writeFileSync(path.join(output, 'cut-' + i + '.txt'), cut.label + ' | edited local recording');
  const framing = cut.mobile ? 'crop=390:844:0:0,scale=-2:930,pad=1440:1000:(ow-iw)/2:60:color=0x102737' : 'scale=1440:1000:force_original_aspect_ratio=decrease,pad=1440:1000:(ow-iw)/2:(oh-ih)/2:color=0x102737';
  run('ffmpeg', ['-y', '-ss', String(cut.start), '-t', String(cut.end - cut.start), '-i', video.path,
    '-vf', 'fps=15,' + framing + ',drawtext=fontfile=qa-font.ttf:textfile=cut-' + i + '.txt:fontsize=24:fontcolor=white:box=1:boxcolor=0x102737:boxborderw=12:x=25:y=15,setsar=1,format=yuv420p',
    '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-movflags', '+faststart', 'cut-' + i + '.mp4'], 'cut-' + i + '-encode.txt');
}
fs.writeFileSync(path.join(output, 'application-concat.txt'), cuts.map((_, i) => "file 'cut-" + i + ".mp4'").join('\n'));
run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', 'application-concat.txt', '-c', 'copy', 'application.mp4'], 'application-encode.txt');
const files = ['intro', 'application', 'proof', 'ids', 'tests', 'sea-lady-email', 'limits'];
fs.writeFileSync(path.join(output, 'concat.txt'), files.map(f => "file '" + f + ".mp4'").join('\n'));
run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', '-movflags', '+faststart', 'operations-after-update.mp4'], 'final-encode.txt');
const metadata = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate', '-of', 'json', 'operations-after-update.mp4'], 'video-metadata.json'));
run('ffmpeg', ['-v', 'error', '-i', 'operations-after-update.mp4', '-f', 'null', '-'], 'video-decode.txt');
const fmt = s => Math.floor(s / 60).toString().padStart(2, '0') + ':' + Math.floor(s % 60).toString().padStart(2, '0');
fs.writeFileSync(path.join(output, 'timestamps.txt'), '00:00 Scope and recording date\n');
let cutStart = 9;
for (const cut of cuts) {
  fs.appendFileSync(path.join(output, 'timestamps.txt'), fmt(cutStart) + ' ' + cut.label + '\n');
  cutStart += cut.end - cut.start;
}
const appSeconds = Number(JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', 'application.mp4'], 'application-metadata.json')).format.duration);
let evidenceStart = 9 + appSeconds;
for (const [label, seconds] of [['Database verification', 14], ['Canonical yacht and storage IDs', 15], ['Fresh Laravel results', 15], ['Actual local Sea Lady email render', 13], ['Remaining acceptance gaps', 16]]) {
  fs.appendFileSync(path.join(output, 'timestamps.txt'), fmt(evidenceStart) + ' ' + label + '\n');
  evidenceStart += seconds;
}
const sha = dir => spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8', windowsHide: true }).stdout.trim();
const manifest = { recordedOn: '2026-12-06', runtime, sourceVideo: video.path, initialWaitTrimmedSeconds: trim, sourceCuts: cuts, counts, backendChecksPass: passed, fullAcceptance: false, backendBaseSha: sha(backend), frontendBaseSha: sha(frontend), uncommittedWorkspaceChangesIncluded: true, metadata };
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(output, 'verification-report.md'), [
  '# Operations after-update recording — 6 December 2026',
  '',
  '**Full acceptance: INCOMPLETE.** This is a fresh recording of the current local working tree, using disposable synthetic records and real Laravel APIs. No production implementation fixes are claimed by this recording task.',
  '',
  '| Verification | Result | Evidence |',
  '| --- | --- | --- |',
  '| Employee/manager browser journey, saved reloads and Kanban drag | PASS | browser-results.json; recording-evidence.json |',
  '| Two Laravel instance placement race | PASS | api-race-results.json |',
  '| Five persisted movements, five completion audits, retained active contract | PASS | database-proof.json; record-ids-and-sql.json |',
  '| Focused Laravel checks | ' + (passed ? 'PASS' : 'FAIL / REVIEW') + ' | backend-tests.txt; backend-junit.xml; backend-check.json |',
  '| Broader Laravel suite | INTERRUPTED / NO RESULT | Runner ended without a usable report; no pass claimed |',
  '| 890 cm duration configuration | Automated evidence only | BookingCentimetersTest; backend-junit.xml |',
  '| Sea Lady reschedule and stale email suppression | Automated/local rendering evidence only | AppointmentScheduleTest; sea-lady-rescheduled.html |',
  '| Existing invoice remains unpaid after completion | UNTESTED in this recording | Recording database has no invoices; zero invoices proves no creation only |',
  '| Single reservation and same yacht across complete winter-to-launch lifecycle | NOT DEMONSTRATED | Recording uses five distinct movement yachts |',
  '| Coordinated linked-task rescheduling | BLOCKED | Retained guard rejects calendar-only moves with open linked tasks |',
  '| Admin account creation/deactivation and separate role login | NOT DEMONSTRATED | Browser uses pre-created isolated fixture accounts and session cookies |',
  '| Actual QR camera scan, photos and offline/reconnect synchronization | UNTESTED | Mobile viewport is not physical-device evidence |',
  '| Two-client realtime and received 15/30/60 minute messages | UNTESTED | Local mail transport and concurrency checks are narrower evidence |',
  '| Approved calibrated Werfcanvas and original T01–T25 acceptance | BLOCKED / UNVERIFIED | Approved configuration and T23–T25 definitions remain unresolved |',
  '',
  'Compilation/reload waits and empty states were edited out; the mobile viewport was cropped and centered. Each retained source interval is listed in manifest.json. The complete application-unedited.webm and timestamped timeline.jpg remain available. The ending evidence panels are clearly labeled and are not represented as application UI.',
  '',
  'The Sea Lady test and 890 cm test use independent fixtures; their IDs do not belong to the five-yacht browser dataset. The actual application mailable was rendered locally, not received in an external mailbox.',
  '',
  'Backend base SHA: `' + manifest.backendBaseSha + '`. Frontend base SHA: `' + manifest.frontendBaseSha + '`. Both working trees contain uncommitted prior updates; these SHAs are not commits of all recorded changes.',
  '',
  'No new product defect fixes are attributed to this task. Recording/export utilities and read-only evidence capture were added. Original feedback remains the acceptance standard.',
].join('\n'));
fs.writeFileSync(path.join(output, 'README.txt'), 'Fresh after-update local workflow recording, 6 December 2026.\n\nApplication run and read-only database checks passed. Backend results: ' + JSON.stringify(counts) + '.\n\nFull acceptance remains incomplete; see final video card and attached original feedback.\nThe five movement yachts are separate records. Sea Lady and 890 cm tests use independent isolated fixtures.\nThe email is an actual Laravel render, not proof of external delivery.\nBase Git SHAs identify repository parents; the working tree includes uncommitted updates.\n');
console.log(JSON.stringify({ video: path.join(output, 'operations-after-update.mp4'), seconds: metadata.format.duration, counts, passed }, null, 2));
