import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import{randomUUID}from'node:crypto';import{spawnSync}from'node:child_process';
const output=path.resolve('artifacts/video02-focused-retest-20261206');const runtime=JSON.parse(fs.readFileSync(path.join(output,'runtime.json')));const env=JSON.parse(fs.readFileSync(path.join(runtime.runtime,'environment.json')));const access=JSON.parse(fs.readFileSync(path.join(runtime.runtime,'credentials.json')));
const backend=path.resolve('../krekelbergkassa-backend');
async function book(data){const start=performance.now();const response=await fetch(runtime.apiOrigin+'/api/v1/portal/booking',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+access.portalToken},body:JSON.stringify(data),signal:AbortSignal.timeout(60000)});return{status:response.status,worker:response.headers.get('x-retest-worker'),elapsed_ms:Math.round(performance.now()-start),body:await response.json()};}
const base={name:'VIDEO02 Returning Owner',email:'sakhideveloper@gmail.com',boat_id:access.boatId,boat:{name:'VIDEO02 Existing Yacht',length_cm:820},date:process.env.CONCURRENCY_DATE||'2027-01-19',start_time:'09:00',service_codes:['kranen'],expected_total_cents:10000};
const competing=await Promise.all(Array.from({length:8},()=>book({...base,submission_key:randomUUID()})));
fs.writeFileSync(path.join(output,'concurrency-last-attempt.json'),JSON.stringify(competing.map(row=>({status:row.status,worker_pid:row.worker,message:row.body.message??null})),null,2));
assert.equal(competing.filter(row=>row.status===201).length,1);assert.ok(competing.filter(row=>row.status!==201).every(row=>[409,422].includes(row.status)));assert.ok(new Set(competing.map(row=>row.worker)).size>=3);
const key=randomUUID();const idempotent=await Promise.all(Array.from({length:5},()=>book({...base,start_time:'11:00',submission_key:key})));
assert.ok(idempotent.every(row=>row.status===201));assert.equal(new Set(idempotent.map(row=>row.body.appointment_id)).size,1);
const winner=competing.find(row=>row.status===201).body.appointment_id;
const proof=spawnSync('php',['scripts/services-retest-database-proof.php',winner],{cwd:backend,env,encoding:'utf8',windowsHide:true});
if(proof.status!==0)throw Error('Raw database proof failed');const database=JSON.parse(proof.stdout);assert.equal(database.raw_overlapping_insert,'PASS');assert.equal(database.statement_rolled_back,true);
const clean=rows=>rows.map(row=>({status:row.status,worker_pid:row.worker,elapsed_ms:row.elapsed_ms,reservation_id:row.body.appointment_id??null}));
const report={status:'PASS',database,concurrentIndependentSubmissions:clean(competing),concurrentIdempotentRetries:clean(idempotent),uniqueReservationsCreated:2,customerId:access.customerId,boatId:access.boatId,applicationResponsesMocked:false};
fs.writeFileSync(path.join(output,'mysql-concurrency.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
