import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const root=path.resolve('artifacts/video01-reverification-20261205'),read=name=>{try{return JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));}catch{return null;}},run=read('final-local-runtime.json');if(new URL(run.origin).hostname!=='127.0.0.1')throw Error('Local only');
console.log('Waiting for public, catalog and final-build fixture browsers to finish before Lighthouse.');
while(!read('local-public/deployed-browser.json')?.completedAt||!read('catalog-completion.json')?.completedAt||read('browser-current-command.json')?.origin!==run.origin)await new Promise(r=>setTimeout(r,2000));
fs.writeFileSync(path.join(root,'lighthouse-run-context.json'),JSON.stringify({...run,startedAt:new Date().toISOString(),otherVerificationBrowsersCompleted:true},null,2));
const child=spawn(process.execPath,['scripts/lighthouse-video01-deployed.mjs'],{env:{...process.env,VIDEO01_LOCAL_ORIGIN:run.origin},windowsHide:true,stdio:'inherit'});const code=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});process.exitCode=code;
