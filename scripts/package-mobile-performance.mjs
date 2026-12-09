import fs from 'node:fs';import path from 'node:path';import{createHash}from'node:crypto';import{spawnSync}from'node:child_process';
const root=path.resolve('artifacts/mobile-performance-20261206'),read=n=>JSON.parse(fs.readFileSync(path.join(root,n),'utf8')),runtime=read('runtime.json'),browser=read('browser-results.json'),command=read('browser-command.json'),lh=read('lighthouse/summary.json'),video=read('video-verification.json'),assets=read('image-assets.json');
if(browser.stats.unexpected||command.exitCode||command.buildId!==runtime.buildId||lh.buildId!==runtime.buildId||lh.pages.length!==6||lh.pages.some(r=>r.status!=='PASS')||video.buildId!==runtime.buildId||video.errors.length||video.failures.length||!lh.completedAt||assets.status!=='PASS')throw Error('Final build verification incomplete');
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'),good=lh.pages.filter(r=>r.device==='mobile').every(r=>r.scores.performance>=90);
const files=['src/app/[locale]/layout.tsx','src/app/[locale]/(site)/page.tsx','src/app/[locale]/(site)/layout.tsx','src/app/[locale]/(site)/contact/page.tsx','src/app/globals.css','src/components/site/ServicePage.tsx','src/components/site/DeferredSection.tsx','src/components/site/DeferredMap.tsx','src/components/cms/CmsProvider.tsx','src/components/cms/CmsImage.tsx','src/components/cms/EditableImage.tsx','src/lib/hooks/useAsync.ts','src/lib/static-image-assets.json','src/components/admin/AppointmentServiceEditor.tsx','src/lib/services/index.ts','tests/browser/cms-media.spec.ts','tests/browser/contact-routing.spec.ts','tests/browser/mobile-performance.spec.ts','playwright.mobile-performance.config.ts'];
const git=spawnSync('git',['-c','safe.directory='+process.cwd().replaceAll('\\','/'),'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true});if(git.status!==0)throw Error('Cannot identify Git HEAD');
const source={...runtime,gitHead:git.stdout.trim(),workingTree:'Uncommitted existing workspace plus these fixes; file hashes identify reviewed source.',recordedAt:new Date().toISOString(),files:files.map(file=>({file,sha256:hash(file)}))};fs.writeFileSync(path.join(root,'source-manifest.json'),JSON.stringify(source,null,2));
const baseline=JSON.parse(fs.readFileSync('artifacts/video01-local-fixes-20261205/lighthouse/summary.json','utf8'));
const rows=lh.pages.map(r=>{const before=baseline.pages.find(b=>b.name===r.name&&b.device===r.device);return`| ${r.name} | ${r.device} | ${before.scores.performance} → ${r.scores.performance} | ${r.metrics['largest-contentful-paint'].display} | ${r.metrics['total-blocking-time'].display} | ${r.metrics['cumulative-layout-shift'].display} | ${r.scores.accessibility} | ${r.scores['best-practices']} |`;}).join('\n');
const report=`# Mobile performance verification — 6 December 2026

Local project: ${runtime.origin}/nl. Production Next.js build connected to configured local WAMP/Laravel/MySQL. Build \`${runtime.buildId}\`; Git HEAD \`${source.gitHead}\` with uncommitted changes identified in source-manifest.json.

## Homepage, winterstalling and contact performance

${good?'PASS':'FAIL'} against the Lighthouse mobile good-score reference of 90. Each score below is an actual audit result, not a predicted result. The local preview intentionally stays noindex (SEO score 69). No deployment acceptance is claimed.

| Page | Device | Performance before → after | LCP | TBT | CLS | Accessibility | Best practices |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows}

Final audits use normal Lighthouse settings: default mobile simulation and desktop preset. The browser regression suite closed before these audits; no build or video encoding ran alongside the final audits. The first final-audit attempt failed to connect to Chrome’s debugging port under the restricted tool environment. Its six executions are FAIL and contain no valid new measurements; old score fields in that failure summary are stale and must be ignored. The audit harness now removes old outputs and validates each requested URL and report timestamp before accepting results. Fresh audits were rerun with local Chrome process access. Intermediate diagnostic runs are retained separately and are not used as final acceptance evidence. Some earlier diagnostic audits overlapped development builds and are unsuitable for acceptance comparisons.

## Remaining performance findings

FAIL: mobile total blocking time remains excessive: homepage 1,630 ms, winterstalling 1,770 ms and contact 1,330 ms. LCP is 2.9 / 2.8 / 2.9 seconds. The final traces show roughly 1.8–2.2 seconds of script evaluation and 1.2–1.5 seconds of style/layout work per page under Lighthouse simulation. These CPU costs remain unresolved; the image and map fixes do not constitute final mobile performance acceptance.

The experimental server-rendered homepage and viewport-gated hydration were not shipped. The former did not demonstrate a sufficient score improvement; the latter lost lower-page content during hydration and was rejected. The final build retains complete lower-page HTML and passes keyboard/navigation checks. No audit threshold, CPU throttling, page content or font branding was changed to manufacture a pass.

## Functional and CMS regression

PASS: ${browser.stats.expected} browser scenarios on this build. Includes actual public NL/EN/DE/FR rendering at mobile/tablet/desktop widths, no horizontal overflow, deferred map loading, image/ALT controls, session recovery, permissions, rich text, translations, and enquiry retry behavior. CMS writes, writing actions and enquiry submissions in these automated cases use HTTP fixtures; they do not prove live AI or external email delivery.

Twelve translation-provider, SEO and cache unit checks passed. The production build completed lint/type validation. ${assets.rows.length} optimized image alternatives decoded successfully, preserve the original aspect ratio and are smaller than their originals. Full-resolution alternatives retain their original dimensions.

The initial expanded regression run had six failures. Two expected the removed neutral filter string; their reset expectation now verifies \`none\`, while non-default adjustment assertions remain unchanged. One contact test now approaches the deferred map before checking its configured URL. Three expired-upload tests exposed a real draft-loss regression during editor revalidation; keeping the editor mounted during that refresh fixed it. The initial failure report and complete successful retest are retained. Trace files are included only where still available; successful reruns replaced some original trace directories.

## Fixes

- Static public fallback photos use smaller AVIF/WebP alternatives, with 480/768-pixel responsive variants, original files and aspect ratios preserved. Explicit CMS uploads, variants and crops retain their delivery behavior.
- Uncropped images no longer install ResizeObservers or update natural-size/mobile state unnecessarily. Cached cropped images still obtain their intrinsic size. Neutral brightness/contrast/saturation filters are omitted; real adjustments remain supported.
- Mobile static photos prefer WebP to avoid paying AVIF decoding costs for small byte savings; desktop retains AVIF. Mobile public pages omit backdrop blur to reduce compositing work.
- Google Maps loads as the visitor approaches its section, rather than during the initial mobile hero.
- Lower sections render within smaller hydration units; off-screen layout is deferred on service/contact pages as on the homepage. Editor mode displays the complete editing surface.
- Published page/global content is server-rendered; redundant initial client reads are skipped once. Client navigation, locale changes and verified editor revision refreshes remain supported. Background public refreshes use transitions; session recovery retains its draft.
- Build validation also caught booking-editor nullable service fields and an undeclared optional product label. These type mismatches were corrected without changing booking prices or write APIs.

## Video

PASS: Mobile-Performance-Verification.mp4 shows current local mobile navigation/scrolling on all three pages, a form draft without submission, and the actual final Lighthouse reports. It is a fresh recording; no archival AI successes or simulated audit scores are used. H.264 output was probed and fully decoded without errors. Performance status remains ${video.performanceStatus}; a clean visitor tour does not imply every Lighthouse target passed.

No live AI requests were made. No real enquiry was submitted or public CMS business content changed. Backend application code was unchanged by these mobile fixes. The MP4 and raw reports are local deliverables; no external upload destination was supplied.
`;
fs.writeFileSync(path.join(root,'RESULTS.md'),report);
const bundle=path.join(root,'evidence-'+runtime.buildId);fs.mkdirSync(bundle,{recursive:true});const redactions=[];
function copy(src,dest){fs.mkdirSync(path.dirname(dest),{recursive:true});if(/\.(json|html|txt|log|md)$/.test(src)&&!src.includes('reviewed-source')){
 const raw=fs.readFileSync(src,'utf8'),safe=raw.replace(/([?&](?:key|api_key|access_token|token)=)[^&"\\\s<>]*/gi,'$1[REDACTED]');fs.writeFileSync(dest,safe);if(raw!==safe)redactions.push(path.relative(bundle,dest));
 }else fs.copyFileSync(src,dest);}
function tree(src,dest){if(!fs.existsSync(src))return;for(const entry of fs.readdirSync(src,{withFileTypes:true})){const a=path.join(src,entry.name),b=path.join(dest,entry.name);entry.isDirectory()?tree(a,b):copy(a,b);}}
for(const name of fs.readdirSync(root)){const f=path.join(root,name);if(fs.statSync(f).isFile()&&/\.(json|md|txt|log)$/.test(name)&&name!=='zip-check.json')copy(f,path.join(bundle,name));}
for(const name of ['lighthouse','before-hydration','before-fresh-bootstrap','before-visible-hydration','failed-regression','lighthouse-launch-failure','browser','server-home','style-diagnostics'])tree(path.join(root,name),path.join(bundle,name));
for(const file of files){const dst=path.join(bundle,'reviewed-source',file);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(file,dst);}
for(const name of fs.readdirSync('scripts').filter(n=>/mobile-performance|public-image/.test(n)))copy(path.join('scripts',name),path.join(bundle,'verification-scripts',name));
for(const[source,entry]of Object.entries(JSON.parse(fs.readFileSync('src/lib/static-image-assets.json','utf8')))){for(const url of[source,entry.webp,entry.avif,...(entry.responsive||[]).map(v=>v.url)].filter(Boolean)){const f=path.resolve('public'+url);if(!f.startsWith(path.resolve('public')+path.sep))throw Error('Asset escapes public directory');copy(f,path.join(bundle,'assets',url.replace(/^\//,'')));}}
copy('artifacts/video01-local-fixes-20261205/lighthouse/summary.json',path.join(bundle,'baseline','summary.json'));
fs.writeFileSync(path.join(bundle,'report-redactions.json'),JSON.stringify({note:'Only credential-like URL query parameters are redacted in report copies; measurements are unchanged. Original local reports remain in the artifact directory.',files:redactions},null,2));
const manifest=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(f!==path.join(bundle,'manifest.json'))manifest.push({path:path.relative(bundle,f).replaceAll('\\','/'),sha256:hash(f)});}}walk(bundle);fs.writeFileSync(path.join(bundle,'manifest.json'),JSON.stringify(manifest,null,2));
const zip=path.join(root,'Mobile-Performance-Evidence.zip');if(fs.existsSync(zip))fs.unlinkSync(zip);const q=s=>"'"+s.replaceAll("'","''")+"'";
const packed=spawnSync('pwsh.exe',['-NoProfile','-Command',`Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory(${q(bundle)},${q(zip)},[IO.Compression.CompressionLevel]::Optimal,$false)`],{encoding:'utf8',windowsHide:true});if(packed.status!==0)throw Error(packed.stderr);
const check=spawnSync('pwsh.exe',['-NoProfile','-Command',`Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead(${q(zip)}); try { $m=$z.GetEntry('manifest.json'); $r=[IO.StreamReader]::new($m.Open()); $items=ConvertFrom-Json $r.ReadToEnd(); $r.Dispose(); foreach($item in $items){$e=$z.GetEntry($item.path); if($null -eq $e){throw ('Missing '+$item.path)}; $stream=$e.Open(); try{$sha=[Security.Cryptography.SHA256]::Create(); $digest=([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-','').ToLowerInvariant(); if($digest -ne $item.sha256){throw ('Hash mismatch '+$item.path)}}finally{$stream.Dispose()}}; Write-Output $items.Count }finally{$z.Dispose()}`],{encoding:'utf8',windowsHide:true});if(check.status!==0)throw Error('ZIP verification failed: '+check.stderr);fs.writeFileSync(path.join(root,'zip-check.json'),JSON.stringify({status:'PASS',verifiedFiles:Number(check.stdout.trim()),sha256:hash(zip),videoSha256:hash(video.mp4)},null,2));
console.log(JSON.stringify({report:path.join(root,'RESULTS.md'),zip,zipSha256:hash(zip),video:video.mp4,videoSha256:hash(video.mp4),files:manifest.length},null,2));
