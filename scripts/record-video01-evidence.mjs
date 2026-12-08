import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
const dir=path.resolve('artifacts/video01');
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
const cms=read(path.join(dir,'cms-retake/video01-evidence.json'));
const completion=read(path.join(dir,'completion-retake/video01-evidence.json'));
const effective=[...cms.chapters,...completion.chapters].filter((c,i,all)=>all.findIndex(other=>other.title===c.title&&other.status==='PASS')===i || (c.status!=='PASS'&&!all.some(other=>other.title===c.title&&other.status==='PASS')));
const lighthouse=read('artifacts/website-acceptance/lighthouse-summary.json');
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:1000},recordVideo:{dir,size:{width:1440,height:1000}}});
const page=await context.newPage(),video=page.video(),start=Date.now();
const report={chapters:[],freshExternalAiRequests:false};
async function card(title,detail,body,seconds=20){
  const c={title,detail,start:(Date.now()-start)/1000,status:'PASS'};
  const file=path.join(dir,'evidence-'+report.chapters.length+'.html');
  fs.writeFileSync(file,`<!doctype html><meta charset="utf-8"><style>body{background:#102337;color:#eef4fa;font:23px/1.6 Arial;margin:48px auto;padding:0 45px;max-width:1220px}h1{font-size:36px;color:#efc476}h2{font-size:26px;color:#efc476}table{border-collapse:collapse;width:100%;font-size:21px}th,td{border-bottom:1px solid #546475;padding:10px;text-align:left}p,li{margin-bottom:12px}.note{color:#efc476}</style><h1>${esc(title)}</h1><p class="note">${esc(detail)}</p>${body}`);
  await page.goto(pathToFileURL(file).href);await page.waitForTimeout(seconds*1000);
  let last=-1;
  for(let i=0;i<20;i++){const y=await page.evaluate(()=>scrollY);if(y===last)break;last=y;await page.mouse.move(1400,400);await page.mouse.wheel(0,370);await page.waitForTimeout(2200);}
  await page.waitForTimeout(5000);c.end=(Date.now()-start)/1000;report.chapters.push(c);
}
try{
  await card('Saved verification evidence','Earlier test runs — not executed live during this recording',
    '<p>Backend regression: <strong>143 passed / 1,989 assertions</strong>, isolated SQLite and provider fakes.</p><p>Focused AI, translation and authorization rerun: <strong>35 passed / 80 assertions</strong>.</p><p>Public route sweep: fourteen routes across NL, EN, DE and FR. Structural browser checks are separate from business content approval.</p><p>Latest editor/contact/PWA browser checks: 16/17 initially passed; the remaining translation review passed its targeted rerun. Those editor checks used HTTP fixtures; the current recording uses a real Laravel API and database.</p><p>Evidence: website-acceptance/RESULTS.md, browser JSON reports and backend JUnit files.</p>');
  await card('Saved Lighthouse measurements','Development environment · incomplete · some measurements predate final fixes · not production acceptance',
    '<table><tr><th>Page / device</th><th>Status</th><th>Performance</th><th>Accessibility</th><th>Best practices</th><th>SEO</th></tr>'+lighthouse.pages.map(p=>'<tr><td>'+esc(p.route+' / '+p.device)+'</td><td>'+esc(p.status)+'</td>'+['performance','accessibility','best-practices','seo'].map(k=>'<td>'+esc(p.scores?.[k]??'—')+'</td>').join('')+'</tr>').join('')+'</table><p>'+esc(lighthouse.note)+'</p><p>Production mobile and desktop Lighthouse remains outstanding.</p>',25);
  const incomplete=effective.filter(c=>c.status!=='PASS');
  await card('Video 01 — acceptance boundaries','Local application demonstration · no production writes · NO FRESH AI REQUESTS',
    '<p>Actual visitor and temporary Super Admin actions use a local Next.js frontend, Laravel API and isolated SQLite database.</p><p>AI examples were saved earlier. The earlier CMS/AI clip is labelled ARCHIVAL throughout. No live AI service was contacted for this recording.</p>'+
    '<h2>Checks still required for final acceptance</h2><ul><li>Approved business/legal content and historical URL / 301 comparison.</li><li>External received enquiry email; this recording shows real local log mail only.</li><li>Production Lighthouse, deployment and staging access protection.</li><li>Search Console and GA4 properties/access.</li><li>Fresh AI generation is excluded at the user’s request.</li><li>No separate reorderable gallery feature is claimed.</li></ul>'+
    (incomplete.length?'<h2>Local scenarios not verified in this take</h2><ul>'+incomplete.map(c=>'<li>'+esc(c.title)+'</li>').join('')+'</ul>':'<p>All included current CMS chapters completed their assertions.</p>')+
    '<p>This recording is evidence of the demonstrated checks, not a declaration that all production acceptance requirements passed.</p>',22);
}finally{await context.close();report.rawVideo=await video.path();await browser.close();fs.writeFileSync(path.join(dir,'evidence-recording.json'),JSON.stringify(report,null,2));}
console.log('Evidence recording saved.');
