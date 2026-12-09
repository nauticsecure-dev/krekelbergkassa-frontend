import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect as baseExpect } from '@playwright/test';
const expect=baseExpect.configure({timeout:30000});
const origin=process.argv[2];
if(!origin || !['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw new Error('A loopback video runtime is required.');
const directory=path.resolve('artifacts/video01');
const nl=JSON.parse(fs.readFileSync('src/i18n/messages/nl.json'));
const report={freshExternalAiRequests:false,chapters:[],errors:[]};
const browser=await chromium.launch({slowMo:150});
const context=await browser.newContext({viewport:{width:1440,height:1000},recordVideo:{dir:directory,size:{width:1440,height:1000}}});
await context.routeWebSocket('**/_next/webpack-hmr',socket=>socket.close());
const page=await context.newPage(), video=page.video(),started=Date.now();
const now=()=> (Date.now()-started)/1000;
const pause=(ms=2000)=>page.waitForTimeout(ms);
const persist=()=>fs.writeFileSync(path.join(directory,'retakes.json'),JSON.stringify(report,null,2));
async function visit(route){await page.goto(origin+route,{waitUntil:'domcontentloaded',timeout:90000});await expect(page.locator('main')).toBeVisible();await pause();}
async function scroll(){let previous=-1;for(let i=0;i<80;i++){const s=await page.evaluate(()=>({y:scrollY,max:document.documentElement.scrollHeight-innerHeight}));if(s.y>=s.max-2)break;
  await page.mouse.move(page.viewportSize().width-20,300);await page.mouse.wheel(0,400);await pause(900);
  if(s.y===previous){await page.locator('body').press('PageDown');await pause(900);}previous=s.y;}
  await pause(1800);}
async function chapter(title,detail,fn){const c={title,detail,start:now(),status:'RUNNING'};report.chapters.push(c);persist();console.log(title);
  try{await fn();c.status='PASS';}catch(e){c.status='INCOMPLETE';c.error=e.message.slice(0,700);report.errors.push({title,error:c.error});await page.screenshot({path:path.join(directory,'retake-issue-'+report.chapters.length+'.png')});console.log(c.error);}
  c.end=now();persist();console.log(c.status+': '+title);}
try{
  await chapter('Visitor CTA navigation — retest','Actual homepage link click and successful destination; no backend fixtures',async()=>{
    await visit('/nl');const cta=page.getByRole('link',{name:nl.home.heroPrimary,exact:true});
    console.log('CTA href: '+await cta.getAttribute('href'));await cta.scrollIntoViewIfNeeded();await pause(3500);
    await cta.click();await expect(page).toHaveURL(/\/nl\/verkoop$/);await expect(page.locator('main h1')).toBeVisible();await pause(5000);await scroll();
  });
  await chapter('Tablet and mobile — corrected layout','768px tablet and 390px mobile; long footer contacts wrap within the viewport',async()=>{
    for(const width of [768,390]){await page.setViewportSize({width,height:width===390?844:1000});
      for(const route of ['/nl','/nl/diensten/winterstalling','/nl/contact']){await visit(route);await scroll();
        const state=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,
          overflow:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1;}).slice(0,8).map(e=>({tag:e.tagName,class:e.className,text:e.textContent.slice(0,60)}))}));
        expect(state.width,JSON.stringify(state)).toBeLessThanOrEqual(state.viewport+1);}}
    await visit('/nl');await page.getByRole('button',{name:nl.header.mainMenu,exact:true}).click();await pause(2500);
    await page.locator('header').getByRole('link',{name:nl.nav.contact,exact:true}).first().click();await expect(page).toHaveURL(/\/nl\/contact$/);await pause(2500);
  });
  await chapter('Video 01 — acceptance boundaries','Local demonstration; production checks remain outstanding; archival AI footage is explicitly labelled',async()=>{
    await page.setViewportSize({width:1440,height:1000});
    const file=path.join(directory,'final-boundaries.html');
    fs.writeFileSync(file,`<!doctype html><html lang="en"><meta charset="utf-8"><style>body{background:#102337;color:#edf5ff;font:26px/1.7 Arial;padding:65px;max-width:1200px;margin:auto}h1{font-size:44px;color:#e8be73}li{margin:14px 0}.note{color:#e8be73}</style><h1>VIDEO 01 — WEBSITE & INLINE CMS</h1><p class="note">Local acceptance demonstration · no production writes</p><ul><li>Real visitor pages, Super Admin editing, uploads, draft/publish, refresh and logout.</li><li>No fresh external AI requests. Saved examples and archival footage are clearly labelled.</li><li>The enquiry is saved locally and its rendered email is inspected; external inbox delivery is not verified.</li></ul><h2>Production acceptance still required</h2><p>Approved content and legal terms · historical URLs and 301s · Search Console and GA4 access · production Lighthouse · production/staging access checks.</p><p>This video does not declare that every production acceptance check has passed.</p></html>`);
    await page.goto(pathToFileURL(file).href);await pause(14000);
  });
}finally{await context.close();report.rawVideo=await video.path();await browser.close();report.durationSeconds=now();persist();console.log('Retakes saved: '+report.rawVideo);}
if(report.errors.length)process.exitCode=1;
