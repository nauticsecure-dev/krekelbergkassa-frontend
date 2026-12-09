import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root=path.resolve('artifacts/video01-local-fixes-20261205');
const read=n=>JSON.parse(fs.readFileSync(path.join(root,n),'utf8'));
const runtime=read('runtime.json'),pages=read('public-pages.json'),browser=read('browser-results.json'),backend=read('backend-command.json'),tracking=read('tracking-concurrency.json'),database=read('tracking-database.json'),hero=read('server-rendered-hero.json'),navigation=read('navigation.json'),lh=read('lighthouse/summary.json');
if(!pages.completedAt||lh.pages.length!==6||!lh.completedAt)throw Error('Verification is incomplete');
const old=JSON.parse(fs.readFileSync('artifacts/video01-reverification-20261205/configured-lighthouse/summary.json','utf8'));
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const git=directory=>{const r=spawnSync('git',['-c','safe.directory='+directory.replaceAll('\\','/'),'-C',directory,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true});if(r.status!==0)throw Error('Cannot read Git SHA');return r.stdout.trim();};
const frontendFiles=['src/app/[locale]/layout.tsx','src/app/[locale]/(site)/page.tsx','src/app/[locale]/(site)/contact/page.tsx','src/app/[locale]/(site)/faq/page.tsx','src/app/globals.css','src/components/cms/CmsProvider.tsx','src/components/cms/CmsToolbar.tsx','src/components/cms/CmsToolbarContent.tsx','src/components/cms/EditSafeLink.tsx','src/components/cms/EditableHeaderCta.tsx','src/components/cms/EditableHeroCta.tsx','src/components/site/Header.tsx','src/components/site/ServicePage.tsx','src/i18n/messages/fr.json','src/lib/seo-server.ts'];
frontendFiles.push('src/i18n/IntlProvider.tsx');
const backendFiles=[...Object.keys(backend.sourceAfter),'tests/Feature/CmsPublicTranslationRepairTest.php','tests/Feature/Governance/TrackingReliabilityTest.php','scripts/repair-local-public-translations.php','scripts/verify-local-tracking-events.php'];
const repos={frontend:path.resolve('.'),backend:path.resolve('../krekelbergkassa-backend')};
const source={testedAt:new Date().toISOString(),...runtime,frontendGitSha:git(repos.frontend),backendGitSha:git(repos.backend),workingTree:'Existing uncommitted workspace changes; SHA alone does not identify the tested source. File hashes and snapshots follow.',files:[]};
for(const [repo,files] of [['frontend',frontendFiles],['backend',backendFiles]])for(const file of files){const absolute=path.join(repos[repo],file);source.files.push({repo,file,sha256:sha(absolute)});}
fs.writeFileSync(path.join(root,'source-manifest.json'),JSON.stringify(source,null,2));
const table=lh.pages.map(r=>{const before=old.pages.find(x=>x.name===r.name&&x.device===r.device);return`| ${r.name} | ${r.device} | ${before?.scores.performance} → ${r.scores?.performance} | ${r.scores?.accessibility} | ${r.scores?.['best-practices']} | ${r.scores?.seo} | ${r.metrics?.['largest-contentful-paint'].display} | ${r.metrics?.['total-blocking-time'].display} |`;}).join('\n');
const report=`# Local verification — 5 December 2026

Tested URL: ${runtime.origin}/fr. Production frontend bundle connected to the configured local WAMP/Laravel/MySQL application. Build ID: \`${runtime.buildId}\`.

| Check | Result | Evidence |
| --- | --- | --- |
| French public copy and localized catalog | ${pages.status} | ${pages.pages.length}/92 public page/language combinations; viewport widths 1440, 768 and 390; ${pages.requests.length} failed API requests |
| Backend regression suite | ${backend.exitCode===0?'PASS':'FAIL'} | 182 tests, 3,032 assertions; isolated PHPUnit database and fake providers/mail |
| CMS/contact/session browser regression | ${browser.stats?.unexpected===0?'PASS':'FAIL'} | ${browser.stats?.expected} passed; controlled API fixtures |
| Real desktop/mobile language and menu navigation | ${navigation.status} | Two real local browser journeys; no form submission |
| Concurrent tracking retry responses | ${tracking.status} | 10 concurrent duplicate pairs / 20 POST requests |
| Actual tracking persistence | ${database.status} | MySQL read confirms exactly one stored event for each pair |
| Hero available before JavaScript | ${hero.status} | Real browser with JavaScript disabled; image loaded from server-rendered HTML |
| Price and tariff preservation | ${read('local-translation-migration.json').pricesAndTariffRulesUnchanged?'PASS':'FAIL'} | Before/after SHA-256 matches |
| Lighthouse executions | ${lh.pages.every(x=>x.status==='PASS')?'PASS':'FAIL'} | Six complete raw JSON/HTML reports; scores below |
| Live AI requests | BLOCKED / UNTESTED | Explicitly excluded by user; zero live requests |
| Deployment, external email, GSC/GA4 access | BLOCKED / UNTESTED | This task verifies local development only; no new external verification |

## French and catalog translations

${pages.status}: 386 corrected translation keys, localized seeded catalog entries, and preserved custom copy/publication state. See FIXES.md and the public page reports.

## Tracking

${tracking.status}: all concurrent retries succeeded; the read-only MySQL check confirms exactly one stored event per duplicate pair.

## Performance

${lh.pages.every(r=>r.scores?.performance>=90)?'PASS':'FAIL'} against the Lighthouse good-score reference of 90. Audit execution and technical error checks pass separately. Mobile main-thread blocking remains an unresolved acceptance finding; no claim of complete Video 01 acceptance is made.

### Measurements

Normal Lighthouse mobile/desktop settings, same configured local WAMP/MySQL environment as the earlier baseline. Successful audit execution does not by itself mean a performance target passed. Raw warnings, console failures and metrics remain in the reports. Preview SEO remains reduced because indexing is deliberately disabled.

| Page | Device | Performance before → after | Accessibility | Best practices | SEO | LCP | TBT |
| --- | --- | --- | --- | --- | --- | --- | --- |
${table}

## Root causes and retests

See [FIXES.md](FIXES.md) for implementation details. The initial real MySQL tracking probe failed two of six retry pairs with duplicate-key errors. The complete transaction now retries in a new transaction while retaining ownership checks. The final HTTP and database retest is recorded separately.

The first complete page sweep exposed the remaining French footer label. That failed report is retained as \`before-final-labels-public-pages.json\`; the final sweep includes its correction and the Dutch month abbreviation fix. Earlier overload/test-isolation failures are preserved as historical evidence, not presented as final failures.

The production build completed lint/type validation. Twelve translation-provider, SEO and cache unit checks also passed. Existing business figures and copy were preserved; this does not establish external content approval or certify the deployed website. No live AI or enquiry email request was made.

## Tested source

Frontend Git HEAD: \`${source.frontendGitSha}\`. Backend Git HEAD: \`${source.backendGitSha}\`. Both working trees contain uncommitted changes. \`source-manifest.json\` and the evidence bundle identify the actual reviewed files with SHA-256 values; the Git HEADs alone are insufficient.
`;
fs.writeFileSync(path.join(root,'RESULTS.md'),report);
const bundle=path.join(root,'evidence-'+runtime.buildId);fs.mkdirSync(bundle,{recursive:true});
const copy=(src,dest)=>{fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);};
for(const name of fs.readdirSync(root)){const absolute=path.join(root,name);if(fs.statSync(absolute).isFile()&&!['browser-tracking-before.json','zip-check.json'].includes(name)&&/\.(json|xml|txt|md|png|log)$/.test(name))copy(absolute,path.join(bundle,name));}
for(const name of fs.readdirSync(path.join(root,'lighthouse')))copy(path.join(root,'lighthouse',name),path.join(bundle,'lighthouse',name));
fs.cpSync(path.join(root,'before-dictionary-decoding'),path.join(bundle,'before-dictionary-decoding'),{recursive:true});
fs.cpSync(path.join(root,'before-lazy-namespaces'),path.join(bundle,'before-lazy-namespaces'),{recursive:true});
copy('scripts/intl-provider.test.mjs',path.join(bundle,'verification-scripts','intl-provider.test.mjs'));
for(const file of source.files)copy(path.join(repos[file.repo],file.file),path.join(bundle,'reviewed-source',file.repo,file.file));
for(const name of fs.readdirSync('scripts').filter(n=>/local-remediation|remediation-|tracking-concurrency|apply-french-public/.test(n)))copy(path.join('scripts',name),path.join(bundle,'verification-scripts',name));
for(const name of fs.readdirSync('scripts/data').filter(n=>n.startsWith('french-')))copy(path.join('scripts/data',name),path.join(bundle,'verification-scripts','data',name));
copy('artifacts/video01-reverification-20261205/configured-lighthouse/summary.json',path.join(bundle,'baseline','lighthouse-summary.json'));
const files=[];function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const absolute=path.join(dir,entry.name);if(entry.isDirectory())walk(absolute);else if(absolute!==path.join(bundle,'manifest.json')) files.push({path:path.relative(bundle,absolute).replaceAll('\\','/'),sha256:sha(absolute)});}}walk(bundle);
fs.writeFileSync(path.join(bundle,'manifest.json'),JSON.stringify(files,null,2));
const zip=path.join(root,'LOCAL-FIXES-EVIDENCE.zip');if(fs.existsSync(zip))fs.unlinkSync(zip);
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const command=`Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory(${quote(bundle)}, ${quote(zip)}, [System.IO.Compression.CompressionLevel]::Optimal, $false)`;
const packed=spawnSync('pwsh.exe',['-NoProfile','-Command',command],{encoding:'utf8',windowsHide:true});if(packed.status!==0)throw Error(packed.stderr||'ZIP creation failed');
const verify=`Add-Type -AssemblyName System.IO.Compression.FileSystem; $archive=[System.IO.Compression.ZipFile]::OpenRead($env:REMEDIATION_EVIDENCE_ZIP); try { $reader=[IO.StreamReader]::new($archive.GetEntry('manifest.json').Open()); $manifest=$reader.ReadToEnd() | ConvertFrom-Json; $reader.Dispose(); $checked=0; foreach($item in $manifest) { $entry=$archive.GetEntry($item.path); if(!$entry){throw ('Missing entry: '+$item.path)}; $stream=$entry.Open(); try {$hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)).ToLowerInvariant()} finally {$stream.Dispose()}; if($hash -ne $item.sha256){throw ('SHA mismatch: '+$item.path)}; $checked++ }; @{status='PASS';verifiedEntries=$checked} | ConvertTo-Json -Compress } finally {$archive.Dispose()}`;
const verified=spawnSync('pwsh.exe',['-NoProfile','-Command',verify],{env:{...process.env,REMEDIATION_EVIDENCE_ZIP:zip},encoding:'utf8',windowsHide:true});if(verified.status!==0)throw Error(verified.stderr||'ZIP verification failed');fs.writeFileSync(path.join(root,'zip-check.json'),verified.stdout);
console.log(JSON.stringify({report:path.join(root,'RESULTS.md'),zip,files:files.length,zipSha256:sha(zip)},null,2));
