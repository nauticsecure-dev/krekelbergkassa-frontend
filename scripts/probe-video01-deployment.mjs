import fs from 'node:fs';
import path from 'node:path';
const output=path.resolve('artifacts/video01-reverification-20261205');fs.mkdirSync(output,{recursive:true});
const origin='https://www.krekelberg-nautic.nl';const pages=[];
for(const route of ['/nl','/nl/contact','/api/health','/robots.txt','/sitemap.xml']){
  const begin=Date.now();try{
    const response=await fetch(origin+route,{signal:AbortSignal.timeout(20000)});const text=await response.text();
    const file='deployed-'+(route.replaceAll('/','-').replace(/^-/,'')||'home')+(route.includes('xml')?'.xml':route.includes('txt')?'.txt':'.html');
    fs.writeFileSync(path.join(output,file),text);
    pages.push({route,status:response.status,url:response.url,milliseconds:Date.now()-begin,file,headers:{server:response.headers.get('server'),'x-powered-by':response.headers.get('x-powered-by'),'x-robots-tag':response.headers.get('x-robots-tag'),'cache-control':response.headers.get('cache-control')}});
  }catch(error){pages.push({route,error:error.message,cause:error.cause?.code,milliseconds:Date.now()-begin});}
  console.log(JSON.stringify(pages.at(-1)));
}
fs.writeFileSync(path.join(output,'deployed-network.json'),JSON.stringify({checkedAt:new Date().toISOString(),origin,identity:'Public company domain discovered from web search; deployment release SHA not verified.',pages},null,2));
