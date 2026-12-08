import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const root=path.resolve('artifacts/video01-reverification-20261205'),read=name=>{try{return JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));}catch{return null;}};
while(read('final-local-runtime.json')?.productionDist!==(process.env.VIDEO01_EXPECTED_DIST||'.next-video01-local-a11y-20261205'))await new Promise(r=>setTimeout(r,2000));const runtime=read('final-local-runtime.json');
const history=path.join(root,'build-b-before-accessibility/regression');fs.mkdirSync(history,{recursive:true});for(const name of ['backend-junit.xml','backend.stdout.txt','backend.stderr.txt','fresh-regression-summary.json','source-before.json','source-after.json'])fs.copyFileSync(path.join(root,name),path.join(history,name));
async function command(script,extra={}){console.log('Running '+script);const child=spawn(process.execPath,[script],{env:{...process.env,...extra},windowsHide:true,stdio:'inherit'});const code=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});if(code!==0)throw Error(script+' failed: '+code);}
await command('scripts/reverify-video01.mjs');
if(process.env.VIDEO01_FINAL_BROWSER==='1')await command('scripts/run-video01-browser-regression.mjs',{VIDEO01_LOCAL_ORIGIN:runtime.origin});
await command('scripts/verify-inline-cms-cache.mjs',{PLAYWRIGHT_BASE_URL:runtime.origin,CMS_CACHE_OUTPUT:path.join(root,'final-cache-browser.json')});
fs.writeFileSync(path.join(root,'lighthouse-run-context.json'),JSON.stringify({...runtime,startedAt:new Date().toISOString(),otherVerificationBrowsersCompleted:true,sourceRegressionCompleted:true},null,2));
await command('scripts/lighthouse-video01-deployed.mjs',{VIDEO01_LOCAL_ORIGIN:runtime.origin});
console.log('Final source regression, cache and six Lighthouse executions completed.');
