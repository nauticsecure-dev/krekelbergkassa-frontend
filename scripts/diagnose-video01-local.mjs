import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {randomBytes} from 'node:crypto';import {chromium,expect} from '@playwright/test';
const output=path.resolve('artifacts/video01-reverification-20261205'),workflow=JSON.parse(fs.readFileSync(path.join(output,'local-workflow/video01-evidence.json'),'utf8'));
const backend=path.resolve('../krekelbergkassa-backend'),runtime=path.resolve(process.argv[2]);
if(!runtime.startsWith(path.join(backend,'storage/cms-text-live-video01-')))throw Error('Isolated runtime required.');
const tokenFile=path.join(runtime,'diagnostic-session-'+randomBytes(6).toString('hex')+'.json');
const env={...process.env,VIDEO01_ISOLATED:'1',APP_ENV:'testing',DB_CONNECTION:'sqlite',DB_DATABASE:path.join(runtime,'video.sqlite'),DB_URL:'',APP_CONFIG_CACHE:path.join(runtime,'diagnostic-config.php'),VIDEO01_TOKEN_FILE:tokenFile,OPENAI_API_KEY:'',ANTHROPIC_API_KEY:'',SENTRY_DSN:'',SENTRY_LARAVEL_DSN:''};
const prepared=spawnSync('php',['scripts/video01-local-test-account.php'],{cwd:backend,env,encoding:'utf8',windowsHide:true});if(prepared.status!==0)throw Error('Diagnostic test session could not be prepared');
const token=JSON.parse(fs.readFileSync(tokenFile,'utf8')).token;fs.unlinkSync(tokenFile);
async function admin(method,body){const response=await fetch(workflow.apiOrigin+'/api/v1/admin/cms/content-blocks/home.werf.p1',{method,headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw Error('Diagnostic API '+response.status+': '+data.message);return data;}
const original=await admin('GET');
const report={origin:workflow.origin,requests:[],consoleErrors:[],facts:{}};const browser=await chromium.launch();
const context=await browser.newContext();await context.addCookies([{name:'krek_session',value:token,url:workflow.origin}]);const page=await context.newPage();
page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(message.text().slice(0,500));});
page.on('response',async response=>{if(response.url().includes('/api/')&&response.request().method()!=='GET'){let data;try{data=await response.json();}catch{}report.requests.push({url:response.url(),method:response.request().method(),status:response.status(),message:data?.message,errors:data?.errors});}});
try{
  await page.goto(workflow.origin+'/nl',{waitUntil:'domcontentloaded'});await expect(page.locator('[data-cms-toggle]')).toBeVisible({timeout:30000});await page.locator('[data-cms-toggle]').click();
  const open=async()=>{await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();const dialog=page.getByRole('dialog');await expect(dialog.locator('[data-cms-input]')).toHaveAttribute('contenteditable','true',{timeout:30000});return dialog;};
  let dialog=await open();await dialog.locator('[data-cms-input]').fill('Lokale verificatie van een opgeslagen concept.');await dialog.locator('[data-cms-save-draft]').click();await expect(dialog).toHaveCount(0,{timeout:30000});report.facts.draftClosed=true;
  dialog=await open();await dialog.locator('[data-cms-publish]').click();await page.waitForTimeout(4000);report.facts.publishDialogRemaining=await dialog.count();await page.screenshot({path:path.join(output,'diagnostic-publish.png')});
}catch(error){report.publishError=error.message;}
finally{await admin('GET').then(current=>admin('PATCH',{page:'home',type:'rich_text',expected_revision:current.cms_revision,publication:'publish',value_by_locale:original.published_value_by_locale||original.value_by_locale})).catch(error=>report.restoreError=error.message);await context.close();}
const publicContext=await browser.newContext({viewport:{width:390,height:844}});const formPage=await publicContext.newPage();
await formPage.addInitScript(()=>{window.__video01Requests=[];const actual=window.fetch;window.fetch=async function(...args){const row={url:String(args[0]),method:args[1]?.method||'GET'};window.__video01Requests.push(row);try{const response=await actual.apply(window,args);row.status=response.status;return response;}catch(error){row.error=String(error);throw error;}};});
try{
  await formPage.goto(workflow.origin+'/nl/contact',{waitUntil:'domcontentloaded'});await formPage.waitForTimeout(3000);report.facts.browser=await formPage.evaluate(()=>({secure:isSecureContext,randomUUID:typeof crypto.randomUUID}));
  const form=formPage.locator('form').filter({has:formPage.locator('textarea')});await form.getByLabel('Uw naam',{exact:true}).fill('Lokale formulierdiagnose — geen actie nodig');await form.locator('input[type=email]').fill('video01@example.invalid');await form.locator('button[aria-haspopup=listbox]').click();await formPage.locator('[role=option][data-option-value=algemeen]').click();await form.locator('textarea').fill('LOCAL-VIDEO01-DIAGNOSTIC: verificatietest, geen reservering of offerte.');await form.locator('button[type=submit]').click();await formPage.waitForTimeout(6000);
  report.formRequests=await formPage.evaluate(()=>window.__video01Requests);report.formText=await form.innerText().catch(()=>null);await formPage.screenshot({path:path.join(output,'diagnostic-contact.png'),fullPage:true});
}catch(error){report.formError=error.message;}
finally{await publicContext.close();await browser.close();fs.writeFileSync(path.join(output,'local-diagnostic.json'),JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
