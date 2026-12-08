import fs from 'node:fs';import{chromium}from'@playwright/test';
const root='artifacts/mobile-performance-20261206',r=JSON.parse(fs.readFileSync(root+'/runtime.json'));
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[],rows=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(r.origin+'/nl');
for(const wait of [0,500,1500]){await page.waitForTimeout(wait);rows.push({wait,at:await page.evaluate(()=>({sections:document.querySelectorAll('main section').length,markers:document.querySelectorAll('[data-hydrate-section]').length,links:document.querySelectorAll('main a').length,height:document.documentElement.scrollHeight}))});}
await page.evaluate(()=>scrollTo(0,1800));await page.waitForTimeout(1000);rows.push({scrolled:true,at:await page.evaluate(()=>({sections:document.querySelectorAll('main section').length,markers:document.querySelectorAll('[data-hydrate-section]').length,links:document.querySelectorAll('main a').length,height:document.documentElement.scrollHeight}))});
await page.screenshot({path:root+'/visible-diagnostic.png'});await browser.close();fs.writeFileSync(root+'/visible-diagnostic.json',JSON.stringify({rows,errors},null,2));console.log(JSON.stringify({rows,errors}));
