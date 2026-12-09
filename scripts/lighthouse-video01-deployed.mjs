import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {chromium} from '@playwright/test';
const local=!!process.env.VIDEO01_LOCAL_ORIGIN,configured=process.env.VIDEO01_LOCAL_CONFIGURED==='1';
const output=path.resolve('artifacts/video01-reverification-20261205/'+(local?(configured?'configured-lighthouse':'local-lighthouse'):'lighthouse'));fs.mkdirSync(output,{recursive:true});
const cli=path.resolve('artifacts/website-acceptance/tools/node_modules/lighthouse/cli/index.js');
const report={origin:process.env.VIDEO01_LOCAL_ORIGIN||'https://www.krekelberg-nautic.nl',environment:local?(configured?'Final local production frontend with the existing configured WAMP/Laravel/MySQL backend. Development verification, not deployed acceptance.':'Current local production bundle with isolated database. Development verification, not deployed acceptance.'):'Public deployed comparison captured before local-only clarification; deployed Git SHA unknown.',statusMeaning:'Per-page PASS means audit execution completed. It does not mean performance acceptance passed.',startedAt:new Date().toISOString(),pages:[]};
if(local&&!['127.0.0.1','localhost'].includes(new URL(report.origin).hostname))throw Error('A loopback local verification origin is required.');
for(const [name,route]of[['home','/nl'],['winterstalling','/nl/diensten/winterstalling'],['contact','/nl/contact']])for(const device of['mobile','desktop']){
  console.log('Lighthouse '+name+' '+device);const stem=path.join(output,name+'-'+device),args=[cli,report.origin+route,'--chrome-flags=--headless --no-first-run','--only-categories=performance,accessibility,best-practices,seo','--output=json','--output=html','--output-path='+stem,'--quiet','--max-wait-for-load=45000'];
  if(device==='desktop')args.push('--preset=desktop');
  const begin=Date.now(),result=spawnSync(process.execPath,args,{env:{...process.env,CHROME_PATH:chromium.executablePath()},encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:8*1024*1024});
  fs.writeFileSync(stem+'.log',(result.stdout||'')+(result.stderr||''));
  let data;try{data=JSON.parse(fs.readFileSync(stem+'.report.json','utf8'));}catch{}
  const row={name,route,device,seconds:(Date.now()-begin)/1000,exitCode:result.status,status:result.status===0&&data&&!data.runtimeError?'PASS':'FAIL',scores:data?Object.fromEntries(Object.entries(data.categories).map(([key,value])=>[key,Math.round(value.score*100)])):null,runtimeError:data?.runtimeError??result.error?.message??null,warnings:data?.runWarnings,findings:data?Object.values(data.audits).filter(a=>a.score!==null&&a.score<1&&a.scoreDisplayMode!=='informative').map(a=>({id:a.id,title:a.title,score:a.score,displayValue:a.displayValue,details:a.details?.type==='opportunity'?a.details:undefined})):[]};
  report.pages.push(row);fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({name,device,status:row.status,scores:row.scores}));
}
report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(report,null,2));
