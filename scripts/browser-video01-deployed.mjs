import fs from 'node:fs';import path from 'node:path';import {chromium} from '@playwright/test';
const local=!!process.env.VIDEO01_LOCAL_ORIGIN;
const output=path.resolve('artifacts/video01-reverification-20261205'+(local?'/local-public':''));fs.mkdirSync(output,{recursive:true});
const origin=process.env.VIDEO01_LOCAL_ORIGIN||'https://www.krekelberg-nautic.nl',locales=['nl','en','de','fr'];
if(local&&!['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw Error('A loopback local verification origin is required.');
const routes=['','diensten','diensten/winterstalling','diensten/afspuiten','diensten/weekje-op-wal','diensten/zelf-werken','over-ons','verkoop','contact','faq','kraanafspraak','voorwaarden','privacy','cookies'];
const report={startedAt:new Date().toISOString(),origin,scope:local?'Local production build with isolated development data':'Deployed public comparison collected before local-only clarification',deployedGitSha:null,productionContentWrites:false,pages:[],api:[],legacy:[],errors:[]};
let editorChunks=[];
if(local){try{const runtime=JSON.parse(fs.readFileSync(path.resolve('artifacts/video01-reverification-20261205/final-local-runtime.json'),'utf8'));report.buildId=runtime.buildId;const manifest=JSON.parse(fs.readFileSync(path.resolve(runtime.productionDist,'react-loadable-manifest.json'),'utf8'));editorChunks=[...new Set(Object.entries(manifest).filter(([key])=>key.includes('LazyCmsModals')).flatMap(([,entry])=>entry.files))].map(file=>'/_next/'+file);report.deferredEditorChunks=editorChunks;}catch{report.editorChunkInventory='Unavailable';}}
const browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});const page=await context.newPage();page.setDefaultTimeout(15000);
const persist=()=>fs.writeFileSync(path.join(output,'deployed-browser.json'),JSON.stringify(report,null,2));
try{
  if(local)for(const endpoint of ['/robots.txt','/sitemap.xml']){const response=await context.request.get(origin+endpoint);const body=await response.text();fs.writeFileSync(path.join(output,endpoint.slice(1)),body);report.api.push({endpoint,status:response.status(),body});}
  for(const endpoint of ['/api/v1/content/contact','/api/v1/opening-hours','/api/v1/contact-subjects','/api/v1/service-catalog/services?audience=public']){
    const response=await context.request.get(origin+endpoint,{timeout:30000});let data;try{data=await response.json();}catch{}
    report.api.push({endpoint,status:response.status(),data});
    if(endpoint.includes('service-catalog')&&data?.services)for(const item of data.services)if(typeof item.slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)&&!routes.includes('diensten/'+item.slug))routes.push('diensten/'+item.slug);
  }
  for(const locale of locales)for(const route of routes){
    const pathname='/'+locale+(route?'/'+route:'');console.log('Review '+pathname);
    const row={pathname};const errors=[];const handler=e=>errors.push(e.message);page.on('pageerror',handler);
    const scripts=[];const scriptRequest=request=>{if(request.resourceType()==='script')scripts.push(request.url());};page.on('request',scriptRequest);
    try{
      const response=await page.goto(origin+pathname,{waitUntil:'domcontentloaded',timeout:60000});await page.waitForTimeout(1600);
      if(local)await page.locator('main h1').first().waitFor({timeout:60000});
      for(let i=0;i<12;i++){const pos=await page.evaluate(()=>({y:scrollY,end:document.documentElement.scrollHeight-innerHeight}));if(pos.y>=pos.end-1)break;await page.mouse.move(1400,400);await page.mouse.wheel(0,750);await page.waitForTimeout(160);}
      Object.assign(row,{status:response.status(),url:page.url(),...await page.evaluate(()=>({title:document.title,description:document.querySelector('meta[name="description"]')?.content,canonical:document.querySelector('link[rel="canonical"]')?.href,robots:document.querySelector('meta[name="robots"]')?.content,language:document.documentElement.lang,hreflang:[...document.querySelectorAll('link[hreflang]')].map(n=>({language:n.hreflang,url:n.href})),h1:[...document.querySelectorAll('main h1')].map(n=>n.textContent),footer:document.querySelector('footer')?.innerText,placeholders:(document.body.innerText.match(/\{(?:name|email|phone|address|company|year)\}/g)||[]),jsonLd:[...document.querySelectorAll('script[type="application/ld+json"]')].map(n=>n.textContent),brokenImages:[...document.querySelectorAll('main img')].filter(n=>n.complete&&!n.naturalWidth).map(n=>n.currentSrc),analyticsScripts:[...document.scripts].filter(n=>/googletagmanager|google-analytics|gtag/.test(n.src)).map(n=>n.src),links:[...document.querySelectorAll('a[href]')].map(n=>n.getAttribute('href'))}))});
      row.overflows=[];for(const width of [1440,768,390]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(100);if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))row.overflows.push(width);}await page.setViewportSize({width:1440,height:1000});
      if(['','diensten/winterstalling','contact'].includes(route))await page.screenshot({path:path.join(output,'deployed-'+locale+'-'+(route.replaceAll('/','-')||'home')+'.png'),fullPage:true,timeout:10000}).catch(()=>{});
      row.pageErrors=errors;
      if(local)row.editorBundleRequests=scripts.filter(url=>editorChunks.includes(new URL(url).pathname));
    }catch(error){row.error=error.message;report.errors.push({pathname,error:error.message});}
    finally{page.off('pageerror',handler);page.off('request',scriptRequest);report.pages.push(row);persist();}
  }
  for(const route of ['/werfactiviteiten/','/contact/','/nl/feed','/nl/admin','/nl/dashboard']){
    const chain=[];let url=origin+route;for(let i=0;i<5;i++){const response=await context.request.get(url,{maxRedirects:0,timeout:30000});chain.push({url,status:response.status(),location:response.headers().location});if(!response.headers().location)break;url=new URL(response.headers().location,url).href;}
    report.legacy.push({route,chain,scope:route.startsWith('/nl/')?'Existing linked/private route check':'Historical URL candidate; approved legacy URL inventory not supplied.'});
  }
  for(const suffix of ['media-blocks/home.hero.image/process','media-blocks/home.hero.image/upload','content-blocks/home.hero.title']){
    const url=origin+'/api/v1/admin/cms/'+suffix;
    const response=suffix.includes('content-blocks')?await context.request.patch(url,{data:{}}):await context.request.post(url,{multipart:{metadata:'{}'}});
    report.api.push({endpoint:url,status:response.status(),scope:local?'Anonymous write denied check. Positive authenticated multipart upload is evidenced separately in local-workflow/video01-evidence.json.':'Anonymous write denied check; no credentials supplied; positive authenticated upload remains blocked.'});
  }
  report.completedAt=new Date().toISOString();report.discoveredPublicRoutes=routes;persist();
}finally{persist();await context.close();await browser.close();}
console.log(JSON.stringify({pages:report.pages.length,errors:report.errors.length,output}));
