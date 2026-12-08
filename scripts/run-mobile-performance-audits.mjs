import fs from 'node:fs';
import {spawn} from 'node:child_process';
const root='artifacts/mobile-performance-20261206';
while(true){let runtime;try{runtime=JSON.parse(fs.readFileSync(root+'/runtime.json','utf8'));}catch{}
  if(runtime?.dist===(process.env.EXPECTED_PERFORMANCE_DIST||'.next-mobile-performance-hydration-20261206'))break;
  await new Promise(r=>setTimeout(r,1000));
}
const child=spawn(process.execPath,['scripts/lighthouse-mobile-performance.mjs'],{stdio:'inherit',windowsHide:true,env:process.env});
process.exitCode=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});
