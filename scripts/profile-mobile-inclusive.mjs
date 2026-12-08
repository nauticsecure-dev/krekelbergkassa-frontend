import fs from 'node:fs';import path from 'node:path';import{chromium}from'@playwright/test';
const root='artifacts/mobile-performance-20261206',runtime=JSON.parse(fs.readFileSync(root+'/runtime.json'));
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),cdp=await context.newCDPSession(page);
await cdp.send('Profiler.enable');await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Profiler.start');await page.goto(runtime.origin+'/nl');await page.waitForTimeout(1500);const{profile}=await cdp.send('Profiler.stop');await browser.close();
const parent=new Map(),inclusive=new Map(),self=new Map();for(const n of profile.nodes)for(const child of n.children||[])parent.set(child,n.id);
for(let i=0;i<profile.samples.length;i++){let id=profile.samples[i],time=(profile.timeDeltas[i]||0)/1000;self.set(id,(self.get(id)||0)+time);while(id!==undefined){inclusive.set(id,(inclusive.get(id)||0)+time);id=parent.get(id);}}
const nodes=profile.nodes.map(n=>({frame:n.callFrame,selfMs:self.get(n.id)||0,inclusiveMs:inclusive.get(n.id)||0}));
for(const n of nodes)if(n.frame.url.startsWith(runtime.origin)){try{const s=fs.readFileSync(path.join(runtime.dist,decodeURIComponent(new URL(n.frame.url).pathname).replace('/_next/','')),'utf8').split('\n')[n.frame.lineNumber];n.snippet=s.slice(Math.max(0,n.frame.columnNumber-35),n.frame.columnNumber+250);}catch{}}
const result={...runtime,diagnosticOnly:true,cpuSlowdown:4,topSelf:[...nodes].sort((a,b)=>b.selfMs-a.selfMs).slice(0,30),topApplication:nodes.filter(n=>n.frame.url.startsWith(runtime.origin)&&!/(2117-|fd9d1056-|main-app-|webpack-)/.test(n.frame.url)).sort((a,b)=>b.inclusiveMs-a.inclusiveMs).slice(0,25)};
fs.writeFileSync(root+'/inclusive-profile.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
