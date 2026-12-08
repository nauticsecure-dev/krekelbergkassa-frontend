import fs from 'node:fs';import path from 'node:path';import net from 'node:net';import {spawn} from 'node:child_process';
const cwd=path.resolve('.'),output=path.resolve('artifacts/video01-reverification-20261205');fs.mkdirSync(output,{recursive:true});
if(process.env.VIDEO01_LOCAL_ORIGIN){
  const origin=process.env.VIDEO01_LOCAL_ORIGIN;
  if(!['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw Error('Local origin required.');
  const env={...process.env,PLAYWRIGHT_BASE_URL:origin,ACCEPTANCE_OUTPUT_DIR:path.join(output,'browser-current'),ACCEPTANCE_REPORT:path.join(output,'browser-current-results.json')};
  const args=['node_modules/@playwright/test/cli.js','test','--config','playwright.acceptance.config.ts','cms-rich-text.spec.ts','cms-session-safety.spec.ts','contact-routing.spec.ts','pwa-hydration.spec.ts','hiswa-card.spec.ts','cms-deferred-faq.spec.ts'];
  const out=fs.openSync(path.join(output,'browser-current.stdout.txt'),'w'),err=fs.openSync(path.join(output,'browser-current.stderr.txt'),'w'),begin=Date.now();
  const child=spawn(process.execPath,args,{cwd,env,windowsHide:true,stdio:['ignore',out,err]});
  const exitCode=await new Promise(resolve=>{child.on('error',()=>resolve(null));child.on('exit',resolve);});fs.closeSync(out);fs.closeSync(err);
  fs.writeFileSync(path.join(output,'browser-current-command.json'),JSON.stringify({command:[process.execPath,...args],origin,exitCode,seconds:(Date.now()-begin)/1000,environment:'Current local production bundle. Browser API fixtures; actual database persistence verified separately by local workflow.'},null,2));
  console.log(JSON.stringify({exitCode,origin}));process.exit(exitCode===0?0:1);
}
const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
const origin='http://127.0.0.1:'+port;
const env={...process.env,NEXT_DIST_DIR:'.next-video01-reverification-20261205',E2E_DEV_LOW_MEMORY:'1',API_PROXY_TARGET:'http://127.0.0.1:65534',NEXT_PUBLIC_API_URL:'/api',SITE_URL:'https://www.krekelberg-nautic.nl',SITE_INDEXABLE:'false',OPENAI_API_KEY:'',ANTHROPIC_API_KEY:'',NEXT_TELEMETRY_DISABLED:'1',PLAYWRIGHT_BASE_URL:origin,ACCEPTANCE_OUTPUT_DIR:path.join(output,'browser'),ACCEPTANCE_REPORT:path.join(output,'browser-results.json')};
const out=fs.openSync(path.join(output,'browser-server.log'),'w');const server=spawn(process.execPath,['scripts/isolated-next-server.cjs',String(port)],{cwd,env,windowsHide:true,stdio:['ignore',out,out]});fs.closeSync(out);
try{
  let ready=false;for(let i=0;i<50;i++){if(server.exitCode!==null)throw Error('Browser regression server exited');try{const response=await fetch(origin+'/nl',{signal:AbortSignal.timeout(12000)});if(response.ok){ready=true;break;}}catch(error){if(i===0)console.log('Readiness: '+error.message);}await new Promise(r=>setTimeout(r,500));}if(!ready)throw Error('Browser regression server did not become ready');
  const file=fs.openSync(path.join(output,'browser.stdout.txt'),'w'),error=fs.openSync(path.join(output,'browser.stderr.txt'),'w');
  const args=['node_modules/@playwright/test/cli.js','test','--config','playwright.acceptance.config.ts','cms-rich-text.spec.ts','cms-session-safety.spec.ts','contact-routing.spec.ts','pwa-hydration.spec.ts'];
  const begin=Date.now(),child=spawn(process.execPath,args,{cwd,env,windowsHide:true,stdio:['ignore',file,error]});const exitCode=await new Promise(r=>{child.on('error',()=>r(null));child.on('exit',code=>r(code));});fs.closeSync(file);fs.closeSync(error);
  fs.writeFileSync(path.join(output,'browser-command.json'),JSON.stringify({command:[process.execPath,...args],origin,exitCode,seconds:(Date.now()-begin)/1000,environment:'Current local frontend. Browser API fixtures; no live AI or real backend writes. Does not certify deployed CMS or database persistence.'},null,2));console.log(JSON.stringify({exitCode,origin}));
}finally{server.kill();server.unref();}
