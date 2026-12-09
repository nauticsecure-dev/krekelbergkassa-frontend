import fs from 'node:fs';import{spawn}from'node:child_process';
const root='artifacts/mobile-performance-20261206';
while(true){let r;try{r=JSON.parse(fs.readFileSync(root+'/runtime.json','utf8'));}catch{}if(r?.dist==='.next-mobile-performance-responsive-20261206')break;await new Promise(r=>setTimeout(r,1000));}
for(const script of ['scripts/regression-mobile-performance.mjs','scripts/lighthouse-mobile-performance.mjs']){
 console.log('Running '+script);const child=spawn(process.execPath,[script],{env:process.env,stdio:'inherit',windowsHide:true});
 const code=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});if(code!==0)throw Error(script+' failed; raw evidence retained.');
}
