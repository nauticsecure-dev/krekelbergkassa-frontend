import fs from 'node:fs';import path from 'node:path';import {chromium,expect} from '@playwright/test';
const local=!!process.env.VIDEO01_LOCAL_ORIGIN;
const output=path.resolve('artifacts/video01-reverification-20261205'+(local?'/local-workflow':''));const resultFile=path.join(output,local?'local-enquiry.json':'deployed-enquiry.json');
if(fs.existsSync(resultFile)){
  const previous=JSON.parse(fs.readFileSync(resultFile,'utf8'));
  if(previous.httpStatus||previous.submissionStarted)throw Error('An enquiry submission is already recorded. Do not submit duplicates.');
  fs.copyFileSync(resultFile,path.join(output,local?'local-enquiry-before-retry.json':'deployed-enquiry-before-selector-fix.json'));
}
const origin=process.env.VIDEO01_LOCAL_ORIGIN||'https://www.krekelberg-nautic.nl',marker=(local?'LOCAL-':'')+'VIDEO01-REVERIFY-'+Date.now();
if(local&&!['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw Error('Local loopback origin required.');
const report={marker,origin,startedAt:new Date().toISOString(),name:'Video 01 verificatietest — geen actie nodig',email:local?'video01@example.invalid':'answer24nl@gmail.com',message:marker+' — Verificatietest van het contactformulier. Geen reservering of offerte gevraagd. Geen actie nodig. Test of ontvanger en berichtgegevens correct aankomen.',status:'BLOCKED',externalEmailReceived:false};
fs.writeFileSync(resultFile,JSON.stringify(report,null,2));
const copy=JSON.parse(fs.readFileSync('src/i18n/messages/nl.json','utf8')).contactPage;
const browser=await chromium.launch();const context=await browser.newContext({viewport:{width:390,height:844},recordVideo:{dir:path.join(output,'enquiry-video'),size:{width:390,height:844}},serviceWorkers:'block'});const page=await context.newPage(),video=page.video();
try{
  await page.goto(origin+'/nl/contact',{waitUntil:'domcontentloaded',timeout:60000});await page.waitForTimeout(2500);
  if(await page.locator('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],input[name="cf-turnstile-response"]').count())throw Error('Human verification required; no challenge bypass attempted.');
  const form=page.locator('form').filter({has:page.locator('textarea')});
  // Deployed labels currently have no label/input association. Use the observed
  // form structure; the accessibility failure remains recorded separately.
  const labeledName=form.getByLabel(copy.fName,{exact:true});
  if(await labeledName.count())await labeledName.fill(report.name);else await form.locator('input.input-base[required]:not([type])').fill(report.name);
  await form.locator('input[type="email"]').fill(report.email);
  await form.locator('button[aria-haspopup="listbox"]').click();await page.locator('[role="option"][data-option-value="algemeen"]').click();
  await form.locator('textarea').fill(report.message);await page.waitForTimeout(2500);
  await page.screenshot({path:path.join(output,'deployed-enquiry-before.png'),fullPage:true});
  const pending=page.waitForResponse(r=>r.url().endsWith('/api/v1/contact')&&r.request().method()==='POST',{timeout:60000});
  report.submissionStarted=true;fs.writeFileSync(resultFile,JSON.stringify(report,null,2));
  await form.getByRole('button',{name:copy.fSubmit,exact:true}).click();const response=await pending;report.httpStatus=response.status();report.response=await response.json().catch(()=>null);
  await page.waitForTimeout(5000);await page.screenshot({path:path.join(output,'deployed-enquiry-after.png'),fullPage:true});
  report.status=response.status()===201?'PASS':'FAIL';report.scope=local?'Real local form submission; isolated Laravel database and log mail; not external delivery.':'Deployed form submission only. Inbox recipient/body must still be read and verified.';
}catch(error){report.error=error.message;await page.screenshot({path:path.join(output,'deployed-enquiry-error.png'),timeout:10000}).catch(()=>{});}
finally{await context.close();report.video=await video.path();await browser.close();fs.writeFileSync(resultFile,JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
