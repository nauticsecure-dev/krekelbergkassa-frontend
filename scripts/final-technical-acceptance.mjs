import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const out = path.join(frontend, 'artifacts/final-acceptance-20261204');
const backendOut = path.join(backend, 'artifacts/final-acceptance-20261204');
fs.mkdirSync(out, {recursive:true});
const read = file => { const b=fs.readFileSync(file); return b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,''); };
const json = file => JSON.parse(read(file));
const write = (name, value) => fs.writeFileSync(path.join(out,name),typeof value==='string'?value:JSON.stringify(value,null,2));
const walk = dir => fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]):[];
const rel = (base,file) => path.relative(base,file).replaceAll('\\','/');
const esc = s => String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const csv = rows => rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n');
function exec(exe,args,log){ const r=spawnSync(exe,args,{cwd:out,encoding:'utf8',windowsHide:true,maxBuffer:32*1024*1024});if(log)write(log,(r.stdout??'')+(r.stderr??''));if(r.status!==0)throw Error(exe+' failed: '+log);return r.stdout; }
const probe = file => JSON.parse(exec('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height','-of','json',file]));
const sources = [
 ['Website and inline CMS','video01/VIDEO-01-Complete-Website-Inline-CMS-Acceptance.mp4','Historical local demonstration; acceptance remains open.'],
 ['Services, pricing and reservations','services-acceptance/Services-Pricing-Reservations-Acceptance.mp4','Historical local demonstration; retained tariffs and synthetic data.'],
 ['CRM, yachts and customer portal','crm-acceptance/crm-acceptance-local.mp4','Historical PARTIAL run; recovery harness stops before final verification.'],
 ['Finance and POS','finance-acceptance/LOCAL-Finance-POS-Acceptance.mp4','Historical local evidence; payment provider simulator, no real settlement.'],
 ['Werfcanvas and employee execution','werfcanvas-acceptance/local-employee-acceptance.mp4','Historical local evidence; synthetic yachts, no physical moves or AI inference.'],
];
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const revisions = Object.fromEntries([['frontend',frontend],['backend',backend]].map(([name,dir])=>[name,spawnSync('git',['-c','safe.directory='+dir.replaceAll('\\','/'),'-C',dir,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).stdout.trim()]));
if(process.argv.includes('--inventory')){
 const pages=walk(path.join(frontend,'src/app')).filter(f=>/page\.(tsx|jsx)$/.test(f)).map(f=>({route:rel(path.join(frontend,'src/app'),f).replace(/\/page\.(tsx|jsx)$/,''),source:rel(frontend,f),status:'UNTESTED',note:'Source inventory does not establish navigation, authorization or deployed availability.'}));
 const tests=walk(path.join(backend,'tests')).filter(f=>f.endsWith('.php')).flatMap(f=>[...read(f).matchAll(/public function (test_\w+)\s*\(/g)].map(m=>({id:rel(backend,f)+'::'+m[1],file:rel(backend,f),name:m[1]})));
 write('module-inventory.json',pages);write('module-inventory.csv',csv([['route','source','acceptance status'],...pages.map(p=>[p.route,p.source,p.status])]));write('test-catalog.json',tests);
 const catalog=json(path.join(backend,'resources/quality/journeys.json'));
 const rows=catalog.cases.flatMap(c=>c.assertions.map(a=>({id:'QC/'+a.id,module:c.title,expected:a.description,status:'BLOCKED',actual:'No approved current-deployment proof in this run.',evidence:'Historical module reports are supporting evidence only.',executionDate:null,applicationVersion:revisions,requiredEnvironment:c.required_environment,candidateTests:tests.filter(t=>c.route_prefixes?.some(prefix=>t.id.toLowerCase().includes(prefix.split('/').at(-1).replaceAll('-','')))).slice(0,20).map(t=>t.id),mappingReviewed:false})));
 write('requirements-to-tests.json',rows);write('requirements-to-tests.csv',csv([['ID','module','expected','actual','status','execution date','frontend SHA','backend SHA','candidate tests (unreviewed)'],...rows.map(r=>[r.id,r.module,r.expected,r.actual,r.status,r.executionDate,revisions.frontend,revisions.backend,r.candidateTests.join('; ')])]));
 fs.copyFileSync(path.join(backend,'resources/quality/journeys.json'),path.join(out,'original-quality-catalog.json'));
 const briefIndex=process.argv.indexOf('--brief');
 if(briefIndex>=0){const brief=read(process.argv[briefIndex+1]);write('original-acceptance-brief.txt',brief);const requirements=brief.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map((expected,i)=>({id:'BRIEF.'+String(i+1).padStart(3,'0'),expected,actual:'No independent complete acceptance result recorded for this requirement.',status:'UNTESTED',executionDate:null,evidence:'See module reports and fresh local test results; manual reconciliation is required.'}));write('brief-requirements.json',requirements);write('brief-requirements.csv',csv([['ID','expected','actual','status','execution date','evidence'],...requirements.map(r=>[r.id,r.expected,r.actual,r.status,r.executionDate,r.evidence])]));}
 const fingerprintFiles=[...['app','routes','resources','database','tests'].flatMap(d=>walk(path.join(backend,d))).map(f=>['backend/'+rel(backend,f),f]),...walk(path.join(frontend,'src')).map(f=>['frontend/'+rel(frontend,f),f]),...[['backend',backend,'composer.lock'],['frontend',frontend,'package-lock.json']].map(([name,root,file])=>[name+'/'+file,path.join(root,file)])].filter(([,f])=>fs.existsSync(f));
 write('source-fingerprints.json',Object.fromEntries(fingerprintFiles.map(([name,f])=>[name,hash(f)])));
 write('version.json',{checkedAt:new Date().toISOString(),revisions,workingTree:'Existing working changes retained; commit SHAs alone do not fingerprint this workspace.',deployedVersion:'UNVERIFIED',productionReady:false});
 console.log(JSON.stringify({pages:pages.length,backendTestMethods:tests.length,originalAssertions:rows.length}));
}
if(process.argv.includes('--encode')){
 fs.copyFileSync('C:/Windows/Fonts/arial.ttf',path.join(out,'font.ttf'));
 const clips=[];
 function card(title,lines,name,seconds=12){write(name+'.txt',[title,'',...lines].join('\n'));exec('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=c=0x102337:s=1440x1160:r=15','-t',String(seconds),'-vf',`drawtext=fontfile=font.ttf:textfile=${name}.txt:fontcolor=white:fontsize=30:x=65:y=110:line_spacing=18`,'-an','-c:v','libx264','-threads','4','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p',name+'.mp4'],name+'.log');clips.push({title,file:name+'.mp4',duration:seconds});}
 card('FINAL TECHNICAL & PRODUCTION ACCEPTANCE',[
 'Krekelberg Nautic | 4 December 2026','Production ready: NO | Acceptance remains OPEN','',
 'Five complete retained module recordings follow at original speed.',
 'Each is prior LOCAL evidence, not a fresh production execution.',
 'Recorded failures and limitations are preserved.',
 'Fresh test and security results are in the accompanying report.',
 'No real payment, signature, AI result or restore is asserted.'
 ],'opening',22);
 for(let i=0;i<sources.length;i++){
  const [title,source,note]=sources[i],file=path.join(frontend,'artifacts',source);
  card(title,['PRIOR LOCAL RECORDING - full length, original speed',...note.match(/.{1,70}(?:\s|$)/g).map(s=>s.trim()),'','This chapter does not establish production acceptance.'],'chapter-'+i,12);
  const name='module-'+i+'.mp4';write('banner-'+i+'.txt','PRIOR LOCAL EVIDENCE | '+title+' | Production ready: NO');
  console.log('Encoding full recording: '+title);
  exec('ffmpeg',['-y','-v','error','-i',file,'-an','-vf',`scale=1440:1100:force_original_aspect_ratio=decrease,pad=1440:1160:(ow-iw)/2:60:color=0x102337,setsar=1,fps=15,drawtext=fontfile=font.ttf:textfile=banner-${i}.txt:fontcolor=white:fontsize=23:x=25:y=18`,'-c:v','libx264','-threads','4','-preset','ultrafast','-crf','22','-pix_fmt','yuv420p',name],'module-'+i+'.log');
  clips.push({title,file:name,duration:Number(probe(path.join(out,name)).format.duration),source,sourceSha256:hash(file),scope:note});
 }
 write('video-clips.json',clips);
 console.log('Full source recordings encoded. Run --finalize after checks finish.');
}
if(process.argv.includes('--report')){
 for(const name of ['backend.txt','backend.xml','backend-retest.txt','backend-retest.xml','quality-targeted.txt','quality-targeted.xml','backend-test-catalog.txt','composer-audit.json','routes.json','schedules.txt'])if(fs.existsSync(path.join(backendOut,name)))fs.copyFileSync(path.join(backendOut,name),path.join(out,name));
 let audit;try{audit=json(path.join(out,'composer-audit.json'));}catch{}
 const advisoryCount=audit?Object.values(audit.advisories??{}).reduce((n,a)=>n+a.length,0):null;
 const backendXml=fs.existsSync(path.join(out,'backend-retest.xml'))?read(path.join(out,'backend-retest.xml')):'';
 const suite=backendXml.match(/<testsuite name=""[^>]*>/)?.[0]??backendXml.match(/<testsuite [^>]*>/)?.[0];
 const totals=Object.fromEntries([...(suite??'').matchAll(/(tests|assertions|errors|failures|skipped|time)="([^"]*)"/g)].map(a=>[a[1],Number(a[2])]));
 const backendSummary=suite?`${totals.tests} tests; ${totals.tests-totals.failures-totals.errors-totals.skipped} passed, ${totals.failures} failed, ${totals.errors} errors, ${totals.skipped} skipped; ${totals.assertions} assertions.`:'Incomplete: see backend-retest.txt; do not count an interrupted run as passed.';
 const executed=[...backendXml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map(m=>{const attrs=Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(a=>[a[1],a[2]]));return {...attrs,status:/<error\b/.test(m[2]??'')?'ERROR':/<failure\b/.test(m[2]??'')?'FAIL':/<skipped\b/.test(m[2]??'')?'SKIPPED':'PASS',runCompletedAt:fs.statSync(path.join(out,'backend-retest.xml')).mtime.toISOString(),applicationVersion:revisions,scope:'Local Laravel in-process test; not deployed acceptance',evidence:'backend-retest.xml'};});
 if(suite&&executed.length!==totals.tests)throw Error('JUnit case inventory does not match suite total');
 write('backend-test-results.json',executed);
 let npmAudit;try{const text=read(path.join(out,'npm-audit.json'));npmAudit=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1));}catch{}
 const npmFindings=npmAudit?.metadata?.vulnerabilities??null;
 write('npm-audit-summary.json',npmFindings??{status:'BLOCKED',reason:'No parseable registry audit result'});
 const frontendText=fs.existsSync(path.join(out,'frontend-tests.txt'))?read(path.join(out,'frontend-tests.txt')):'Not run';
 const supporting=path.join(out,'supporting-reports');fs.mkdirSync(supporting,{recursive:true});
 for(const [name,file] of [['website.html','video01/VIDEO-01-acceptance-report.html'],['services.html','services-acceptance/acceptance-report.html'],['crm.txt','crm-acceptance/acceptance-report.txt'],['finance.json','finance-acceptance/acceptance-summary.json'],['werfcanvas.html','werfcanvas-acceptance/acceptance-report.html']])fs.copyFileSync(path.join(frontend,'artifacts',file),path.join(supporting,name));
 for(const name of ['finance-final-acceptance-20261204.md','inline-cms-acceptance-20261203.md','services-final-acceptance-20261203.md'])fs.copyFileSync(path.join(backend,'docs',name),path.join(supporting,name));
 const blockers=[
 ...(!executed.length||executed.some(t=>t.status!=='PASS')?['Fresh backend regression includes failures, errors, skips or missing results; inspect backend-test-results.json.']:[]),
 'Three failed Quality Center checks passed a separate targeted rerun (3 tests, 34 assertions). Concurrent source changes were observed during the broad run; a clean full run against a stable snapshot is still required.',
 `${advisoryCount??'Unverified'} Composer advisories reported; no dependency remediation or clean retest is claimed.`,
 `Frontend npm audit: ${npmFindings?.total??'unknown'} findings, including ${npmFindings?.critical??'unknown'} critical and ${npmFindings?.high??'unknown'} high. No clean retest or remediation is claimed.`,
 'Retained CRM browser run is PARTIAL; second-customer browser isolation and final database verification were not reached.',
 'Selective POS returns and damaged/non-restock decisions remain a documented functional gap.',
 'Provider processing, actual signed documents, settlement, OCR/AI output and recipient delivery are unverified.',
 'Actual isolated backup restoration, recovery duration and restored record/document checks are unverified.',
 'Deployed queue workers, scheduled executions, safe failed-job recovery and monitoring notification are unverified.',
 'Deployed HTTPS, migrations, environment separation, current source fingerprint and controlled rollback are unverified.',
 'Original incident root cause and original Videos 1-6 identity reconciliation are not established by available proof.',
 'Complete original requirements mapping requires human review; candidate source matches do not establish coverage.',
 'Full cross-module end-to-end workflow, exhaustive role matrix, performance and privacy/analytics acceptance remain open.',
 'No Super Admin release approval was performed.'
 ];
 write('remaining-blockers.json',blockers);
 write('acceptance-summary.json',{checkedAt:new Date().toISOString(),productionReady:false,acceptanceComplete:false,revisions,backendSummary,backendStatuses:executed.reduce((a,t)=>(a[t.status]=(a[t.status]??0)+1,a),{}),targetedQualityRetest:'3 passed; 34 assertions; overlaps broad run; see quality-targeted.xml',composerAdvisories:advisoryCount,npmFindings,composerPackages:Object.keys(audit?.advisories??{}),frontendSummary:frontendText.split('\n').filter(s=>/^ℹ|^# (tests|pass|fail|skipped)|^✖/.test(s)),blockers,fixesThisRun:[],executionEnvironment:'Local isolated automated tests; retained prior local videos',superAdminApproval:'NOT PERFORMED'});
 for(const [name,text] of Object.entries({
 'backup-restoration-report.txt':'BLOCKED / UNVERIFIED. No actual isolated restore was performed in this run. No recovery duration or complete restored data set is asserted. Active databases were not restored or overwritten.',
 'deployment-and-rollback.txt':'UNVERIFIED. Workspace commit references are in version.json. Deployed artifacts, TLS, migrations, supervisor/cron, production configuration and controlled rollback require actual deployment-environment evidence. No deployment was performed.',
 'performance-measurements.txt':'No fresh production performance measurements. Historical local Werfcanvas timing samples are in ../werfcanvas-acceptance/summary.json. These do not establish production response times, query counts or capacity.',
 'bug-fixes-and-root-causes.txt':'No application fix or dependency remediation is claimed in this run. First broad PHPUnit attempt exhausted PHP 128 MB memory and terminated; rerun uses 512 MB and a separate writable view cache. Broad rerun: 605 passed, 3 failed, 8613 assertions. The failures were Quality Center run sealing (expected 200, received 409) twice and private-proof status (expected BLOCKED, received STALE). A separate unchanged-test rerun passed all 3 cases and 34 assertions. Source changes were observed during the broad run, including YardServiceBoard.tsx at 19:59:19 client time; test discovery increased from 608 to 611. Source invalidation is consistent with these failures, but exact causation for every request was not independently traced. Freshness gates were retained. A clean full run against a stable snapshot remains required. Historical application fixes/root causes are in the linked module reports.',
 'security-audit.txt':`Composer live registry audit: ${advisoryCount??'unknown'} advisories. See composer-audit.json. npm registry audit output is in npm-audit.json. Audits report dependencies only; full incident review and penetration testing have not been completed. No production credentials are included. No clean-security or production-readiness claim is made.`
 }))write(name,text+'\n');
 const documents=[['Website / CMS','supporting-reports/website.html'],['Services','supporting-reports/services.html'],['CRM','supporting-reports/crm.txt'],['Finance','supporting-reports/finance.json'],['Werfcanvas','supporting-reports/werfcanvas.html']];
 write('acceptance-report.html',`<!doctype html><meta charset="utf-8"><title>Final technical acceptance — OPEN</title><style>body{font:18px/1.6 system-ui;max-width:1100px;margin:45px auto;padding:20px;background:#102337;color:#edf4fb}h1,h2,a{color:#efc476}aside{border:2px solid #ed9b63;padding:20px}pre{white-space:pre-wrap;font-size:14px;overflow-wrap:anywhere}td,th{text-align:left;padding:10px;border-bottom:1px solid #65788b}video{width:100%}</style><h1>Final technical & production acceptance</h1><p>4 December 2026 · Krekelberg Nautic · local evidence review</p><aside><strong>Production ready: NO. Acceptance remains OPEN.</strong><p>This package preserves actual failures and missing evidence. It does not grant release approval.</p></aside><h2>Final MP4</h2><video controls src="Krekelberg-Final-Technical-Acceptance.mp4"></video><p>Five full retained module recordings, original speed, clearly labelled prior local evidence; fresh test/audit review at the end. Silent recording with readable chapter cards. <a href="timestamps.txt">Chapter timestamps</a>.</p><h2>Fresh verification</h2><p>Backend: ${esc(backendSummary)}</p><p>Composer advisories: ${advisoryCount??'unknown'}.</p><pre>${esc(frontendText.split('\n').slice(-15).join('\n'))}</pre><p><a href="backend-retest.txt">Actual backend output</a> · <a href="backend-retest.xml">JUnit results</a> · <a href="frontend-tests.txt">Frontend tests</a> · <a href="composer-audit.json">Composer audit</a> · <a href="npm-audit.json">npm audit</a></p><h2>Inventory and traceability</h2><p><a href="module-inventory.csv">All discovered frontend pages</a> · <a href="requirements-to-tests.csv">Original Quality Center assertions and candidate tests</a> · <a href="original-quality-catalog.json">Unchanged original catalog</a> · <a href="version.json">Workspace versions</a>. Candidate mappings require review; all original deployed acceptance assertions remain blocked without approved evidence.</p><h2>Remaining blockers</h2><ul>${blockers.map(b=>'<li>'+esc(b)+'</li>').join('')}</ul><h2>Supporting reports</h2><ul>${documents.map(([n,u])=>`<li><a href="${u}">${n}</a> (historical evidence)</li>`).join('')}${['backup-restoration-report.txt','deployment-and-rollback.txt','performance-measurements.txt','bug-fixes-and-root-causes.txt','security-audit.txt'].map(n=>`<li><a href="${n}">${n}</a></li>`).join('')}</ul><h2>Version references</h2><pre>${esc(JSON.stringify(revisions,null,2))}</pre><p>No independent Super Admin release approval has occurred.</p>`);
 console.log(JSON.stringify({backendSummary,advisoryCount,productionReady:false}));
}
if(process.argv.includes('--finalize')){
 const clips=json(path.join(out,'video-clips.json'));const summary=json(path.join(out,'acceptance-summary.json'));
 write('closing.txt',['CURRENT TECHNICAL ACCEPTANCE RESULTS','',`Composer audit: ${summary.composerAdvisories} advisories reported.`,`npm audit: ${summary.npmFindings?.total??'unknown'} findings; ${summary.npmFindings?.critical??'unknown'} critical, ${summary.npmFindings?.high??'unknown'} high.`,`Backend broad run: ${summary.backendStatuses.PASS??0} passed, ${summary.backendStatuses.FAIL??0} failed.`,`Separate retest: 3 passed / 34 assertions; overlaps broad run.`,'Source changes observed: a clean full stable run is still required.','Frontend: 40 tests passed, no failures or skips; TypeScript passed.','','Actual broad-run and retest output/JUnit are in the package.','Failures, errors and skipped checks are not passes.','','Missing proof: real providers, complete business workflow,','backup restore, deployed workers, monitoring and rollback.','','Production ready: NO | Release approval: NOT PERFORMED','Acceptance remains OPEN. Review all remaining blockers.'].join('\n'));
 exec('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=c=0x102337:s=1440x1160:r=15','-t','35','-vf','drawtext=fontfile=font.ttf:textfile=closing.txt:fontcolor=white:fontsize=28:x=65:y=90:line_spacing=15','-an','-c:v','libx264','-threads','4','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p','closing.mp4'],'closing.log');
 clips.push({title:'Fresh verification and remaining release blockers',file:'closing.mp4',duration:35});
 let cursor=0;for(const c of clips){c.start=cursor;cursor+=c.duration;c.end=cursor;}
 const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(n=>String(n).padStart(2,'0')).join(':');
 write('timestamps.txt',clips.map(c=>clock(c.start)+' '+c.title+(c.source?' [PRIOR LOCAL RECORDING]':'')).join('\n')+'\n');
 write('chapters.ffmeta',';FFMETADATA1\ntitle=Krekelberg Final Technical Acceptance - OPEN\n'+clips.map(c=>`\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(c.start*1000)}\nEND=${Math.round(c.end*1000)}\ntitle=${c.title}\n`).join(''));
 write('concat.txt',clips.map(c=>`file '${c.file}'`).join('\n'));
 const final='Krekelberg-Final-Technical-Acceptance.mp4';
 exec('ffmpeg',['-y','-v','error','-f','concat','-safe','0','-i','concat.txt','-f','ffmetadata','-i','chapters.ffmeta','-map','0:v:0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart',final],'assembly.log');
 const verification=probe(path.join(out,final));if(Math.abs(Number(verification.format.duration)-cursor)>2)throw Error('Final duration mismatch');
 write('video-manifest.json',{file:final,sha256:hash(path.join(out,final)),verification,clips,priorRecordingsUncut:true,priorRecordingsOriginalSpeed:true,audio:'Silent; readable evidence and chapter cards',productionReady:false});
 exec('ffmpeg',['-y','-v','error','-ss','8','-i',final,'-frames:v','1','preview.png'],'preview.log');
 console.log(JSON.stringify({file:path.join(out,final),duration:cursor,bytes:verification.format.size}));
}
