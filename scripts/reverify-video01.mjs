import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {spawnSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
const frontend=path.resolve('.'),backend=path.resolve('../krekelbergkassa-backend');
const output=path.join(frontend,'artifacts/video01-reverification-20261205');
fs.mkdirSync(output,{recursive:true});
const write=(name,value)=>fs.writeFileSync(path.join(output,name),typeof value==='string'?value:JSON.stringify(value,null,2));
const walk=dir=>fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]):[];
const snapshot=()=>Object.fromEntries([[frontend,['src','public/sw.js','next.config.mjs','tsconfig.json','tsconfig.check.json','package-lock.json','tests/browser','playwright.acceptance.config.ts']],[backend,['app/Http/Controllers/Api/V1/Admin/Cms','app/Services','tests/Feature','database/migrations','database/seeders/SettingsSeeder.php','phpunit.xml','composer.lock']]].flatMap(([base,names])=>names.flatMap(n=>{const p=path.join(base,n);return fs.existsSync(p)?fs.statSync(p).isDirectory()?walk(p):[p]:[];})).map(file=>[path.relative(path.dirname(frontend),file).replaceAll('\\','/'),createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
const before=snapshot();write('source-before.json',before);
const revisions={};for(const [name,dir] of [['frontend',frontend],['backend',backend]]){
  const git=args=>spawnSync('git',['-c','safe.directory='+dir.replaceAll('\\','/'),'-C',dir,...args],{encoding:'utf8',windowsHide:true}).stdout.trim();
  revisions[name]={gitSha:git(['rev-parse','HEAD']),dirty:git(['status','--porcelain']).length>0,workingTree:'Uncommitted changes; hashes in source-before.json. Git SHA alone does not identify tested files.'};
}
write('tested-version.json',{capturedAt:new Date().toISOString(),revisions,deployment:'Local regression only; deployed release SHA not available.',liveAi:'BLOCKED by prior instruction excluding live AI requests.'});
const historical=path.join(output,'historical');fs.mkdirSync(historical,{recursive:true});
const manifest=[];
for(const [base,relative] of [[frontend,'artifacts/website-acceptance/RESULTS.md'],...['browser-results.json','final-browser.json','mobile-retest.json','translation-retest.json','mobile-diagnosis.json','lighthouse-summary.json'].map(n=>[frontend,'artifacts/website-acceptance/'+n]),...[ 'website-acceptance-junit.xml','website-acceptance-tests.txt','website-ai-final-junit.xml'].map(n=>[backend,'storage/logs/'+n])]){
  const source=path.join(base,relative);if(!fs.existsSync(source))continue;
  const target=path.join(historical,path.basename(source));fs.copyFileSync(source,target);
  manifest.push({source:relative,file:'historical/'+path.basename(source),sha256:createHash('sha256').update(fs.readFileSync(target)).digest('hex'),kind:'Historical raw evidence; not a fresh deployed test.'});
}
write('historical-evidence-manifest.json',manifest);
const storage=path.join(output,'runtime/storage');for(const sub of ['framework/views','framework/cache/data','framework/sessions','logs','app/private','app/public'])fs.mkdirSync(path.join(storage,sub),{recursive:true});
const env={...process.env,APP_ENV:'testing',APP_KEY:'base64:'+randomBytes(32).toString('base64'),APP_CONFIG_CACHE:path.join(output,'runtime/config.php'),APP_ROUTES_CACHE:path.join(output,'runtime/routes.php'),LARAVEL_STORAGE_PATH:storage,VIEW_COMPILED_PATH:path.join(storage,'framework/views'),OPENAI_API_KEY:'',ANTHROPIC_API_KEY:'',SENTRY_DSN:'',SENTRY_LARAVEL_DSN:'',XDEBUG_MODE:'off'};
async function run(name,exe,args,cwd){
  const begin=Date.now(),out=fs.openSync(path.join(output,name+'.stdout.txt'),'w'),err=fs.openSync(path.join(output,name+'.stderr.txt'),'w');
  console.log('Running '+name);const child=spawn(exe,args,{cwd,env,windowsHide:true,stdio:['ignore',out,err]});
  const result=await new Promise(resolve=>{child.on('error',e=>resolve({exitCode:null,error:e.message}));child.on('exit',(code,signal)=>resolve({exitCode:code,signal}));});
  fs.closeSync(out);fs.closeSync(err);const row={name,command:[exe,...args],cwd,seconds:(Date.now()-begin)/1000,...result};write(name+'.result.json',row);console.log(name+': exit '+result.exitCode);return row;
}
const results=await Promise.all([
  run('backend','php',['-d','memory_limit=512M','vendor/phpunit/phpunit/phpunit','--filter','Cms|Contact|HomeHero|Hiswa|ImageProcessor|WritingAssistant|Translation','--log-junit',path.join(output,'backend-junit.xml')],backend),
  run('frontend-seo-cache',process.execPath,['--test','scripts/seo.test.mjs','scripts/inline-cms-cache.test.mjs'],frontend),
  run('frontend-types',process.execPath,['node_modules/typescript/bin/tsc','--project','tsconfig.check.json'],frontend),
]);
const after=snapshot();write('source-after.json',after);const changed=Object.keys({...before,...after}).filter(f=>before[f]!==after[f]);
write('fresh-regression-summary.json',{checkedAt:new Date().toISOString(),results,sourceChangedDuringTests:changed,sourceStable:changed.length===0,environment:'Local isolated PHPUnit and Node regression. Provider requests disabled; not deployed acceptance.'});
console.log(JSON.stringify({output,sourceChangedDuringTests:changed.length,results:results.map(r=>({name:r.name,exitCode:r.exitCode}))}));
