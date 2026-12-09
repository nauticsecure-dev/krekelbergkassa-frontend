import fs from 'node:fs';import path from 'node:path';import{spawn}from'node:child_process';
const root=path.resolve('artifacts/mobile-performance-20261206');let runtime;
while(true){try{runtime=JSON.parse(fs.readFileSync(path.join(root,'runtime.json'),'utf8'));}catch{}if(runtime?.dist==='.next-mobile-performance-visible-20261206')break;await new Promise(r=>setTimeout(r,1000));}
const args=['node_modules/@playwright/test/cli.js','test','--config','playwright.mobile-performance.config.ts','mobile-performance.spec.ts','cms-media.spec.ts','cms-session-safety.spec.ts','--grep','lower public content|keyboard service link|public mobile rendering|contact map waits|media controls wait|image adjustments|expired .*image upload'];
const out=fs.openSync(path.join(root,'visible-safety.stdout.txt'),'w'),err=fs.openSync(path.join(root,'visible-safety.stderr.txt'),'w');
const child=spawn(process.execPath,args,{env:{...process.env,PLAYWRIGHT_BASE_URL:runtime.origin,ACCEPTANCE_OUTPUT_DIR:path.join(root,'visible-safety'),ACCEPTANCE_REPORT:path.join(root,'visible-safety.json')},stdio:['ignore',out,err],windowsHide:true});
const code=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});fs.closeSync(out);fs.closeSync(err);
if(code!==0)throw Error('Visibility hydration safety checks failed; evidence retained.');
const audit=spawn(process.execPath,['scripts/lighthouse-mobile-performance.mjs'],{env:process.env,stdio:'inherit',windowsHide:true});
process.exitCode=await new Promise(r=>{audit.on('error',()=>r(1));audit.on('exit',r);});
