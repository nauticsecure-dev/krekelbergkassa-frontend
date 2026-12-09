import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
const frontend=fileURLToPath(new URL('../',import.meta.url));
const output=path.join(frontend,'artifacts/e2e-after-update-20261206');
const runtime=fs.readFileSync(path.join(output,'runtime.txt'),'utf8').trim();
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const browserResult=read(path.join(runtime,'playwright.json'));
const journeyCompleted=browserResult.stats.expected===1 && !browserResult.stats.unexpected && !browserResult.stats.skipped;
let result=fs.existsSync(path.join(runtime,'journey-result.json')) ? read(path.join(runtime,'journey-result.json')) : {status:'FAIL',ids:read(path.join(runtime,'record-ids.json')),chapters:read(path.join(runtime,'progress.json')).chapters,blocked:['CRM returned a permission error for the isolated staff fixture'],untested:['contract signing','payment','planning','Kanban','Werfcanvas','employee execution','storage lifecycle','financial reconciliation','final portal return']};
function run(exe,args,name,cwd=output) {
 const r=spawnSync(exe,args,{cwd,windowsHide:true,encoding:'utf8',maxBuffer:20*1024*1024});
 fs.writeFileSync(path.join(output,name),(r.stdout||'')+(r.stderr||''));
 if(r.status!==0) throw Error(name+' failed: '+r.error?.message);
 return r.stdout;
}
const backend=path.resolve(frontend,'../krekelbergkassa-backend');
const proof=JSON.parse(run('php',[path.join(backend,'scripts/export-e2e-video-proof.php'),runtime],'database-proof.json'));
if(!proof.single_customer_and_yacht || !proof.relationships_match) throw Error('Record relationship verification failed.');
if(proof.tables.appointments.count!==1 || proof.tables.stalling_contracts.count!==(journeyCompleted?1:0)) throw Error('Unexpected duplicate journey records.');
if(!proof.calculator_booking_consistency.matches_recorded_crane_preview) throw Error('Recorded calculator and saved booking differ.');
result.ids=proof.ids;
fs.writeFileSync(path.join(output,'journey-result.json'),JSON.stringify(result,null,2));
const videos=fs.readdirSync(path.join(runtime,'test-results'),{recursive:true}).filter(p=>p.endsWith('.webm'));
if(videos.length!==1) throw Error('Expected one continuous fresh source.');
fs.copyFileSync(path.join(runtime,'test-results',videos[0]),path.join(output,'application-unedited.webm'));
for(const name of ['record-ids.json','calculator.json','signhost-state.json','playwright.json']) if(fs.existsSync(path.join(runtime,name))) fs.copyFileSync(path.join(runtime,name),path.join(output,name));
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const cards=[
 ['intro',10,`<h1>Krekelberg — fresh workflow retest</h1><p>6 December 2026 · updated local working tree</p><p>Marieke van Dijk → Maasparel · 980 × 335 cm</p><p>Website / calculator → registration → yacht → reservation → CRM access attempt</p><p class="warn">Overall: FAIL at CRM permission check. The full journey is incomplete.</p><small>Continuous new application recording. Synthetic isolated data. Local SMTP capture. No production writes.</small>`],
 ['proof',18,`<h1>Same customer and yacht — database proof</h1><pre>${esc(JSON.stringify(result.ids,null,2))}</pre><p>Customers: ${proof.tables.customers.count} · Yachts: ${proof.tables.boats.count} · Reservations: ${proof.tables.appointments.count} · Contracts: ${proof.tables.stalling_contracts.count}</p><p>Customer/yacht links match: ${proof.relationships_match}<br>Crane preview → saved booking: €110.00 · 980 cm</p><small>Read-only SQL and rows: database-proof.json. Approved tariff source not independently validated.</small>`],
 ['limits',22,`<h1>Full workflow completion: FAIL / BLOCKED</h1><p>CRM returned “User does not have the right permissions” for the isolated manager fixture. Root cause remains unverified.</p><p>Separately, configured Signhost is disabled and sandbox keys are absent.</p><p class="warn">Contract, payment, planning, Kanban, Werfcanvas, employee execution, storage lifecycle, reconciliation and final portal return: UNTESTED in this run.</p><p>Booking snapshot matches the €110 crane preview at 980 cm. This does not establish approved tariff correctness.</p><small>The browser test failed. No full acceptance or production readiness is claimed.</small>`]
];
const browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 for(const [name,,html] of cards){
  await page.setContent('<meta charset="utf-8"><style>body{margin:0;padding:45px 55px;background:#102737;color:#edf6fa;font:23px/1.45 Arial}h1{font-size:36px;color:#68ded0}pre{font:19px/1.5 Consolas;white-space:pre-wrap}small{font-size:18px;color:#bdced8}.warn{color:#ffd083}</style>'+html);
  await page.screenshot({path:path.join(output,name+'.png')});
 }
} finally {await browser.close();}
for(const [name,seconds] of cards) run('ffmpeg',['-y','-loop','1','-i',name+'.png','-t',String(seconds),'-vf','fps=20,format=yuv420p','-an','-c:v','libx264','-preset','fast','-crf','23',name+'.mp4'],name+'-encode.txt');
run('ffmpeg',['-y','-i','application-unedited.webm','-vf','fps=20,scale=1280:800,setsar=1,format=yuv420p','-an','-c:v','libx264','-preset','fast','-crf','23','application.mp4'],'application-encode.txt');
fs.writeFileSync(path.join(output,'concat.txt'),['intro','application','proof','limits'].map(n=>`file '${n}.mp4'`).join('\n'));
run('ffmpeg',['-y','-f','concat','-safe','0','-i','concat.txt','-c','copy','-movflags','+faststart','krekelberg-after-update-workflow.mp4'],'final-encode.txt');
const metadata=JSON.parse(run('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height','-of','json','krekelberg-after-update-workflow.mp4'],'video-metadata.json'));
run('ffmpeg',['-v','error','-i','krekelberg-after-update-workflow.mp4','-f','null','-'],'decode-check.txt');
run('ffmpeg',['-y','-i','krekelberg-after-update-workflow.mp4','-vf',`fps=1/${Math.max(1,Number(metadata.format.duration)/15)},scale=384:-1,tile=3x5`,'-frames:v','1','contact-sheet.jpg'],'preview-encode.txt');
const git=dir=>spawnSync('git',['-c','safe.directory='+dir.replaceAll('\\','/'),'rev-parse','HEAD'],{cwd:dir,encoding:'utf8',windowsHide:true}).stdout.trim();
const manifest={created:new Date().toISOString(),status:result.status,freshContinuousRecording:true,runtime,baseShas:{frontend:git(frontend),backend:git(backend)},uncommittedUpdatesIncluded:true,metadata,sha256:createHash('sha256').update(fs.readFileSync(path.join(output,'krekelberg-after-update-workflow.mp4'))).digest('hex')};
fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
fs.writeFileSync(path.join(output,'README.txt'),"Fresh workflow retest after update — 6 December 2026\n\nOVERALL: FAIL / BLOCKED. The complete business workflow did not pass.\n\nThe new continuous recording uses one synthetic customer and one yacht.\nWebsite, registration, locally captured verification email, address/password setup,\ncalculator, yacht persistence and reservation are demonstrated.\nThe calculator selection loads successfully using persistent local file cache.\nRead-only database verification confirms one customer, one yacht, one reservation,\nand the saved crane booking at 980 cm / EUR 110.00 matching its preview.\nApproved source tariffs and operational limits are not independently validated.\n\nCRM failed with a permission error for the isolated staff fixture. The browser test\nfailed; this error is not represented as a verified production defect.\nRoot cause is not established by this recording. No contract was created in this run.\nSignhost is also disabled and lacks sandbox keys in the checked local configuration.\nContract/signing, payment, planning execution, Kanban, Werfcanvas movement, employee\ncompletion, full storage lifecycle, reconciliation and final portal return are UNTESTED.\nNo payment or signing success is simulated.\n\nEarlier attempts remain documented separately: the first omitted the required\ncustomer address; subsequent runs exposed the recording harness using an array\ncache that lost calculator tokens between requests. The final run uses file cache\nand verifies selection retrieval and saved price consistency. Prior passes are not\ncounted as final acceptance and their videos are not compiled into this recording.\n\nLocal isolated Laravel / Next.js. SMTP capture does not prove external delivery.\nBase Git SHAs identify parent commits; the working trees contain uncommitted updates.\nSee manifest.json, playwright.json, journey-result.json and database-proof.json.\n");
console.log(JSON.stringify({output,seconds:metadata.format.duration,status:manifest.status}));
