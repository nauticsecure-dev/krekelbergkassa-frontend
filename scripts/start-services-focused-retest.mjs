import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const frontend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'), backend=path.resolve(frontend,'../krekelbergkassa-backend');
const output=path.join(frontend,'artifacts/video02-focused-retest-20261206'); fs.mkdirSync(output,{recursive:true});
const runtime=fs.mkdtempSync(path.join(backend,'storage/services-retest-20261206-')); const storage=path.join(runtime,'storage');
for(const folder of ['framework/views','framework/cache/data','framework/sessions','logs','app/private','app/public'])fs.mkdirSync(path.join(storage,folder),{recursive:true});
const env={...process.env,APP_ENV:'testing',APP_DEBUG:'false',APP_KEY:'base64:'+randomBytes(32).toString('base64'),
  DB_CONNECTION:'mysql',DB_DATABASE:process.env.SERVICES_RETEST_DB||'krekelberg_services_retest_20261206_a',DB_URL:'',
  LARAVEL_STORAGE_PATH:storage,VIEW_COMPILED_PATH:path.join(storage,'framework/views'),APP_CONFIG_CACHE:path.join(runtime,'config.php'),APP_ROUTES_CACHE:path.join(runtime,'routes.php'),
  SERVICES_RETEST_ISOLATED:'1',SERVICES_RETEST_RUNTIME:runtime,CACHE_STORE:'file',SESSION_DRIVER:'array',MAIL_MAILER:'log',AUTH_MAIL_MAILER:'array',
  CRANE_NOTIFICATION_RECIPIENTS:'sakhideveloper@gmail.com',QUEUE_CONNECTION:'sync',BROADCAST_CONNECTION:'null',
  SEED_ADMIN_PASSWORD:randomBytes(24).toString('base64url'),SIGNHOST_ENABLED:'false',MOLLIE_KEY:'',MOLLIE_TEST_KEY:'',MOLLIE_LIVE_KEY:'',OPENAI_API_KEY:'',ANTHROPIC_API_KEY:'',
  SENTRY_DSN:'',SENTRY_LARAVEL_DSN:'',TWILIO_ACCOUNT_SID:'',TWILIO_AUTH_TOKEN:'',XDEBUG_MODE:'off',
  FILESYSTEM_DISK:'local',FILESYSTEM_PUBLIC_ROOT:path.join(storage,'app/public'),
  LIFT_MAX_WIDTH_CM:'400',LIFT_MAX_WEIGHT_KG:'10000',LIFT_MAX_LENGTH_CM:'1699',
  NEXT_PUBLIC_API_URL:'/api',NEXT_DIST_DIR:'.next-services-focused-20261206',E2E_DEV_LOW_MEMORY:'1',NEXT_TELEMETRY_DISABLED:'1',SITE_INDEXABLE:'false',
  NEXT_FONT_GOOGLE_MOCKED_RESPONSES:path.join(frontend,'tests/fixtures/journey-fonts.cjs'),NODE_OPTIONS:'--max-old-space-size=3072'};
const children=[]; let stopping=false;
function run(exe,args,cwd,name){const result=spawnSync(exe,args,{cwd,env,windowsHide:true,encoding:'utf8',maxBuffer:20*1024*1024});fs.writeFileSync(path.join(output,name),(result.stdout||'')+(result.stderr||''));if(result.error||result.status!==0)throw Error(name+' failed');}
function start(exe,args,cwd,name,extra={}){const fd=fs.openSync(path.join(runtime,name),'a');const child=spawn(exe,args,{cwd,env:{...env,...extra},windowsHide:true,stdio:['ignore',fd,fd]});fs.closeSync(fd);children.push(child);return child;}
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function ready(url,child){for(let i=0;i<120;i++){if(child.exitCode!==null)throw Error('Local worker exited');try{if((await fetch(url,{signal:AbortSignal.timeout(10000)})).ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Server readiness timeout');}
function stop(){if(stopping)return;stopping=true;for(const child of children.reverse())child.kill();process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
try{
  console.log('Migrating dedicated MySQL database and creating synthetic fixtures.');
  run('php',['artisan','migrate','--force','--no-interaction'],backend,'mysql-migrations.txt');
  for(const name of ['UserSeeder','ProductSeeder','OpeningHourSeeder','SettingsSeeder'])run('php',['artisan','db:seed','--class='+name,'--force','--no-interaction'],backend,name+'.txt');
  run('php',['scripts/services-retest-fixtures.php'],backend,'fixtures.txt');
  const apiPort=await port(),webPort=await port(),apiOrigin=env.APP_URL='http://127.0.0.1:'+apiPort,origin=env.FRONTEND_URL='http://127.0.0.1:'+webPort;env.API_PROXY_TARGET=apiOrigin;
  // Runtime credentials/environment stay private and outside the delivery package.
  fs.writeFileSync(path.join(runtime,'environment.json'),JSON.stringify(env));
  const router=path.join(runtime,'router.php');fs.writeFileSync(router,`<?php
require ${JSON.stringify(path.join(backend,'vendor/autoload.php').replaceAll('\\','/'))};
$app=require ${JSON.stringify(path.join(backend,'bootstrap/app.php').replaceAll('\\','/'))};
$app->useStoragePath(getenv('LARAVEL_STORAGE_PATH'));
$started=microtime(true);$queries=0;$dbms=0;
$app->booted(function()use(&$queries,&$dbms,$started){
 Illuminate\\Support\\Facades\\Mail::alwaysTo('sakhideveloper@gmail.com');
 Illuminate\\Support\\Facades\\DB::listen(function($q)use(&$queries,&$dbms){$queries++;$dbms+=$q->time;});
 Illuminate\\Support\\Facades\\Event::listen(Illuminate\\Foundation\\Http\\Events\\RequestHandled::class,function($e)use(&$queries,&$dbms,$started){
  file_put_contents(getenv('SERVICES_RETEST_RUNTIME').'/requests.jsonl',json_encode(['worker'=>getmypid(),'path'=>$e->request->path(),'method'=>$e->request->method(),'status'=>$e->response->getStatusCode(),'elapsed_ms'=>round((microtime(true)-$started)*1000,2),'queries'=>$queries,'database_ms'=>$dbms]).PHP_EOL,FILE_APPEND|LOCK_EX);
 });
 Illuminate\\Support\\Facades\\Event::listen(Illuminate\\Mail\\Events\\MessageSent::class,function($e){$m=$e->message;$id=hash('sha256',$m->toString());file_put_contents(getenv('SERVICES_RETEST_RUNTIME').'/email-'.$id.'.html','<aside>LOCAL LOG TRANSPORT CAPTURE</aside>'.$m->getHtmlBody());});
});
header('X-Retest-Worker: '.getmypid());
$app->handleRequest(Illuminate\\Http\\Request::capture());`);
  const workers=[];for(let i=0;i<3;i++){const p=await port();const child=start('php',['-d','memory_limit=512M','-d','zend_extension=opcache','-d','opcache.enable_cli=1','-S','127.0.0.1:'+p,router],path.join(backend,'public'),'worker-'+i+'.log');await ready('http://127.0.0.1:'+p+'/api/health',child);workers.push(p);}
  const gateway=start(process.execPath,['scripts/services-api-pool.cjs',String(apiPort),path.join(runtime,'STOP-POOL'),...workers.map(String)],frontend,'gateway.log');
  await ready(apiOrigin+'/api/health',gateway);
  fs.writeFileSync(path.join(runtime,'environment.json'),JSON.stringify(env));
  console.log('Building an isolated production Next bundle.');
  run(process.execPath,['node_modules/next/dist/bin/next','build'],frontend,'production-build.txt');
  const web=start(process.execPath,['scripts/isolated-next-server.cjs',String(webPort)],frontend,'frontend.log',{VIDEO01_PRODUCTION_DIST:env.NEXT_DIST_DIR});
  await ready(origin+'/nl/diensten',web);
  const report={origin,apiOrigin,workerPorts:workers,database:env.DB_DATABASE,runtime,output,frontendMode:'production bundle',buildId:fs.readFileSync(path.join(frontend,env.NEXT_DIST_DIR,'BUILD_ID'),'utf8').trim(),
    mysqlVersion:'8.4.7',pricingFixture:'DUMMY-20261206-v1',capacityFixture:{length_cm:1699,width_cm:400,weight_kg:10000},applicationResponsesMocked:false};
  fs.writeFileSync(path.join(output,'runtime.json'),JSON.stringify(report,null,2));console.log('READY '+origin);
  setInterval(()=>{if(fs.existsSync(path.join(runtime,'STOP')))stop();},500);
}catch(error){console.error(error.message);for(const child of children.reverse())child.kill();process.exitCode=1;}
