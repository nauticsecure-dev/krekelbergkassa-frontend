import fs from 'node:fs';
import path from 'node:path';
import {chromium} from '@playwright/test';
const root=path.resolve('artifacts/video01-local-fixes-20261205'),runtime=JSON.parse(fs.readFileSync(path.join(root,'runtime.json'),'utf8'));
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),cdp=await context.newCDPSession(page);
await cdp.send('Profiler.enable');await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Profiler.start');
await page.goto(runtime.origin+'/nl');await page.waitForTimeout(4000);const{profile}=await cdp.send('Profiler.stop');
const counts=new Map();for(let i=0;i<profile.samples.length;i++)counts.set(profile.samples[i],(counts.get(profile.samples[i])||0)+(profile.timeDeltas[i]||0));
const nodes=profile.nodes.map(n=>({...n,milliseconds:(counts.get(n.id)||0)/1000})).sort((a,b)=>b.milliseconds-a.milliseconds).slice(0,30),sources=new Map();
for(const node of nodes){const frame=node.callFrame;if(frame.scriptId&&frame.url.startsWith(runtime.origin)){if(!sources.has(frame.scriptId)){try{sources.set(frame.scriptId,fs.readFileSync(path.join(runtime.dist,decodeURIComponent(new URL(frame.url).pathname).replace('/_next/','')),'utf8'));}catch{}}const source=sources.get(frame.scriptId);if(source)node.snippet=source.split('\n')[frame.lineNumber]?.slice(Math.max(0,frame.columnNumber-30),frame.columnNumber+250);}}
fs.writeFileSync(path.join(root,'home-cpu-profile.json'),JSON.stringify({origin:runtime.origin,throttling:4,nodes},null,2));console.log(nodes.map(n=>({ms:n.milliseconds,frame:n.callFrame,snippet:n.snippet})));await browser.close();
