import{test}from'node:test';import assert from'node:assert/strict';import{assertOutputEvidence}from'./lib/acceptance-output-gate.mjs';
test('API/database success cannot grant acceptance when rendered output is missing or wrong',()=>{
 assert.throws(()=>assertOutputEvidence({status:'PASS',apiStatus:200,databaseSaved:true}));
 assert.throws(()=>assertOutputEvidence({status:'PASS',gitSha:'fixture',sourceFingerprint:'fixture',inventory:['email'],renderedOutputChecks:[{status:'FAIL',artifact:'email.html'}]}));
 assert.doesNotThrow(()=>assertOutputEvidence({status:'OPEN',reason:'Untested'}));
});
