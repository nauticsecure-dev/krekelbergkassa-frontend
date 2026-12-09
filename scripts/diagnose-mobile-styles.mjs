import fs from 'node:fs';import path from'node:path';import http from'node:http';import{spawn}from'node:child_process';import{chromium}from'@playwright/test';
// Diagnostic CSS overrides only. These results must never be acceptance scores.
const root=path.resolve('artifacts/mobile-performance-20261206/style-diagnostics');fs.mkdirSync(root,{recursive:true});
const target='http://127.0.0.1:3045',cli=path.resolve('artifacts/website-acceptance/tools/node_modules/lighthouse/cli/index.js');
const variants=[
 ['baseline',''],
 ['system-fonts','@media(max-width:767px){body{font-family:Arial,sans-serif!important}h1,h2,h3,h4,h5,h6,.font-display,.heading-display,.heading-section{font-family:Georgia,serif!important}}'],
 ['no-backdrop','@media(max-width:767px){*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}'],
 ['combined','@media(max-width:767px){body{font-family:Arial,sans-serif!important}h1,h2,h3,h4,h5,h6,.font-display,.heading-display,.heading-section{font-family:Georgia,serif!important}*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}'],
];
if(process.env.DIAGNOSTIC_FORMATS_ONLY==='1')variants.splice(0,variants.length,['webp-photos',''],['webp-photos-no-backdrop','@media(max-width:767px){*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}']);
for(const[name,css]of variants){
 const proxy=http.createServer((req,res)=>{const url=new URL(req.url,target);if(name.startsWith('webp-photos')&&url.pathname.startsWith('/img/krek/optimized/'))url.pathname=url.pathname.replace(/\.avif$/,'.webp');const up=http.request(url,{method:req.method,headers:{...req.headers,host:url.host,...(url.pathname.endsWith('.css')?{'accept-encoding':'identity'}:{})}},response=>{
  const headers={...response.headers};if((headers['content-type']||'').includes('text/css')){const chunks=[];response.on('data',c=>chunks.push(c));response.on('end',()=>{delete headers['content-length'];delete headers.etag;res.writeHead(response.statusCode,{...headers,'cache-control':'no-store'});res.end(Buffer.concat(chunks).toString()+css);});}
  else{res.writeHead(response.statusCode,headers);response.pipe(res);}
 });up.on('error',()=>res.writeHead(502).end());req.pipe(up);});
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+proxy.address().port,stem=path.join(root,name),log=fs.openSync(stem+'.log','w');
 const child=spawn(process.execPath,[cli,origin+'/nl','--chrome-flags=--headless --no-first-run','--only-categories=performance,accessibility,best-practices,seo','--output=json','--output=html','--output-path='+stem,'--quiet'],{env:{...process.env,CHROME_PATH:chromium.executablePath()},stdio:['ignore',log,log],windowsHide:true});
 const code=await new Promise(r=>{child.on('error',()=>r(1));child.on('exit',r);});fs.closeSync(log);await new Promise(r=>proxy.close(r));if(code!==0)throw Error(name+' diagnostic failed');
 const report=JSON.parse(fs.readFileSync(stem+'.report.json','utf8'));console.log(JSON.stringify({name,diagnosticOnly:true,score:report.categories.performance.score*100,benchmarkIndex:report.environment.benchmarkIndex,LCP:report.audits['largest-contentful-paint'].displayValue,TBT:report.audits['total-blocking-time'].displayValue,layout:report.audits['mainthread-work-breakdown'].details.items}));
}
