const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const write = (p,s) => fs.writeFileSync(path.join(root,p),s);
let runner = read('scripts/test-customer-portal-live.mjs');
runner = runner.replace("const crm = process.argv.includes('--crm-acceptance');", 'const crm = true;')
 .replace("'portal-live-'", "'e2e-after-update-'")
 .replace("const nextDirectory = 'tmp/portal-live/' + path.basename(runtime);", "const nextDirectory = '.next-e2e-after-update';")
 .replace("const nextConfig = nextDirectory + '.tsconfig.json';", "const nextConfig = 'tsconfig.e2e-video.json';")
 .replace("extends: '../../tsconfig.json'", "extends: './tsconfig.json'")
 .replaceAll('../../next-env.d.ts','next-env.d.ts').replaceAll('../../src/','src/')
 .replace("NEXT_TELEMETRY_DISABLED: '1',", "NEXT_TELEMETRY_DISABLED: '1', E2E_DEV_LOW_MEMORY: '1',")
 .replace("SESSION_DRIVER: 'array', CACHE_STORE: 'array'", "SESSION_DRIVER: 'array', CACHE_STORE: 'file'")
 .replace("'playwright.crm-acceptance.config.ts'", "'playwright.e2e-video.config.ts'");
const a=runner.indexOf('  const proof = runPhp('), b=runner.indexOf('} catch (error)',a);
runner=runner.slice(0,a)+"  console.log('Fresh journey recorded: ' + runtime);\n"+runner.slice(b);
runner=runner.replace("  console.log('Local customer portal evidence: ' + runtime);", "  console.log('Fresh end-to-end evidence: ' + runtime);\n  fs.mkdirSync(path.join(frontend,'artifacts/e2e-after-update-20261206'),{recursive:true});\n  fs.writeFileSync(path.join(frontend,'artifacts/e2e-after-update-20261206/runtime.txt'),runtime);");
write('scripts/record-e2e-after-update.mjs',runner);
write('playwright.e2e-video.config.ts',read('playwright.crm-acceptance.config.ts').replace('crm-acceptance-live.spec.ts','e2e-after-update.spec.ts'));
const source=read('tests/browser/crm-acceptance-live.spec.ts');
let prefix=source.slice(0,source.indexOf("  await chapter('01"))
 .replace('CRM acceptance: registration, recovery, two yachts, profile, booking, admin and mobile','Fresh single-yacht end-to-end attempt after update')
 .replace('LOCAL ACCEPTANCE · isolated SQLite · SMTP capture · Signhost sandbox not connected','FRESH LOCAL RETEST · one customer / one yacht · local SMTP · Signhost unavailable')
 .replace('page.waitForTimeout(1000)','page.waitForTimeout(1800)')
 .replace('chapters.push(title); await pause();', "chapters.push(title); writeFileSync(join(runtime,'progress.json'),JSON.stringify({chapters})); await pause();");
const section=(start,end)=>source.slice(source.indexOf("  await chapter('"+start),source.indexOf("  await chapter('"+end));
let registration=section('01','02')+`
  await chapter('02 — Customer address and password setup');
  await visit('/nl/dashboard/settings');
  const profile=page.locator('form').filter({has:page.locator('input[name=street]')});
  for(const [name,value] of Object.entries({phone:'+31612345679',street:'Havenstraat',house_number:'12',postal_code:'6041 AB',city:'Roermond',country:'NL'})) await profile.locator('[name='+name+']').fill(value);
  const savedProfile=response('PUT','/portal/me'); await profile.getByRole('button',{name:nl.portalAccount.save,exact:true}).click(); expect((await savedProfile).status()).toBe(200);
  await page.getByLabel('Nieuw wachtwoord (12–72 tekens)',{exact:true}).fill(password);
  await page.getByLabel('Bevestig nieuw wachtwoord',{exact:true}).fill(password);
  const passwordSaved=response('PUT','/portal/password'); await page.getByRole('button',{name:'Wachtwoord opslaan',exact:true}).click(); expect((await passwordSaved).status()).toBe(200); await pause();
`;
let boats=section('03','04');
boats=boats.slice(0,boats.indexOf("  await page.getByRole('button', { name: /Maasparel/ }).click();"))
 .replace('03 — Two yachts, dimension validation, duplicate prevention, edits and private documents','03 — Create one yacht and verify persistence')
 .replace(" await addBoat('Noorderlicht', 'sail');",'')
 .replace(" await expect(page.getByRole('button', { name: /Noorderlicht/ })).toBeVisible();",'');
let booking=section('04','05')
 .replace("  await visit('/nl/kraanafspraak');", `  await visit('/nl/diensten');
  const bookingCalculator=page.locator('#prijsberekening');
  await bookingCalculator.getByRole('textbox',{name:nl.yardPricing.lengthMetres,exact:true}).fill('9,80');
  await expect(bookingCalculator).toContainText('110,00');
  const loadedSelection=page.waitForResponse(r=>r.request().method()==='GET' && new URL(r.url()).pathname.includes('/booking-selections/'));
  await bookingCalculator.getByRole('button',{name:nl.nav.bookCrane,exact:true}).click();
  await expect(page).toHaveURL(/kraanafspraak\\?selection=/);
  expect((await loadedSelection).status()).toBe(200);
  await pause();`)
 .replace("  await expect(page.getByPlaceholder('Cruiser 34', { exact: true })).toHaveValue('Grand Sturdy 32');",'')
 .replace('  const receiptLink', "  writeFileSync(join(runtime,'record-ids.json'),JSON.stringify({email,boatId:boat.id,appointmentId}));\n  const receiptLink");
let admin=section('06','07');
admin=admin.slice(0,admin.indexOf('  await loginCustomer();'))
 .replace('  const confirm =', "  writeFileSync(join(runtime,'record-ids.json'),JSON.stringify({email,customerId,boatId:boat.id,appointmentId}));\n  const confirm =");
const calculator=`
  await chapter('02 — Calculator using the same yacht length');
  await visit('/nl/diensten');
  const calc=page.locator('#prijsberekening'); await calc.scrollIntoViewIfNeeded();
  await calc.getByRole('textbox',{name:nl.yardPricing.lengthMetres,exact:true}).fill('9,80');
  await pause(); const calculatorText=await calc.innerText();
  writeFileSync(join(runtime,'calculator.json'),JSON.stringify({lengthCm:980,text:calculatorText}));
`;
const ending=`
  await chapter('07 — Draft storage contract: same customer and yacht');
  const created=await api('POST','stalling',{customer_id:customerId,boat_id:boat.id,type:'winter',start_date:'2026-12-07',end_date:'2027-04-01',send_contract_email:false,auto_invoice:false,notes:'Synthetic end-to-end retest; no agreed price; do not activate.'},staffToken);
  expect(created.status()).toBe(201);
  const contract=await created.json(); const contractId=contract.id ?? contract.data?.id;
  expect(contractId).toBeTruthy();
  const ids={email,customerId,boatId:boat.id,appointmentId,contractId};
  writeFileSync(join(runtime,'record-ids.json'),JSON.stringify(ids,null,2));
  await visit('/nl/admin/stalling/'+(contract.public_id || contractId)); await pause();
  const signing=await api('GET','stalling/'+contractId+'/signhost',undefined,staffToken);
  const signingState=await signing.json();
  writeFileSync(join(runtime,'signhost-state.json'),JSON.stringify({status:signing.status(),body:signingState},null,2));
  expect(signingState.configured).toBe(false);
  await chapter('08 — Same customer portal: reservation, storage and finance');
  await loginCustomer();
  for(const route of ['dashboard/afspraken','dashboard/stalling','dashboard/facturen']) {await visit('/nl/'+route);await pause();}
  const appointments=await (await api('GET','portal/appointments')).json();
  expect(appointments.appointments.find((row:{id:string})=>row.id===appointmentId).status).toBe('confirmed');
  const result={status:'BLOCKED',ids,chapters,signhost:signingState,calculatorText,errors,
    demonstrated:['website','registration via local SMTP','calculator input 980 cm','one yacht persisted','booking existing yacht','CRM match','reservation confirmed','draft contract via real API','same customer portal'],
    blocked:['actual Signhost signing, webhook, signed PDF'],
    untested:['Mollie payment','planning execution','Kanban execution','Werfcanvas movement','employee completion','storage lifecycle','finance reconciliation'],
    limitations:['Local synthetic records; external delivery unproven','No agreed contract price; draft not activated','Contract created through API, not UI acceptance','Tariff correctness not established by calculator capture']};
  writeFileSync(join(runtime,'journey-result.json'),JSON.stringify(result,null,2));
  await page.setContent('<main style="background:#102737;color:white;padding:55px;font:24px/1.5 Arial;min-height:700px"><h1>End-to-end retest: BLOCKED at signing</h1><p>One customer: Marieke van Dijk · One yacht: Maasparel</p><p>Fresh website → calculator → registration → yacht → booking → CRM → draft storage contract → customer portal.</p><p>Signhost configured: false. Signing and signed PDF are blocked.</p><p>Payment → planning → Kanban → Werfcanvas → employee → storage completion → finance: UNTESTED in this journey.</p><p>Actual record IDs and responses are saved. This is not acceptance sign-off.</p></main>');
  await page.waitForTimeout(14000);
});
`;
write('tests/browser/e2e-after-update.spec.ts',prefix+registration+calculator+boats+booking+admin+ending);
console.log('Prepared fresh single-customer, single-yacht recording runner.');
