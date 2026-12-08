import { applicability, applyApplicability, actionInventory, verificationLabel } from './lib/admin-verification-policy.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const directory = 'artifacts/admin-audit';
const matrix = JSON.parse(fs.readFileSync(`${directory}/source-matrix.json`, 'utf8'));
const reports = fs.readdirSync(directory).filter(name => /-results\.json$/.test(name)).map(name => ({file:`${directory}/${name}`, report:JSON.parse(fs.readFileSync(`${directory}/${name}`,'utf8'))})).sort((a,b)=>new Date(a.report.stats.startTime)-new Date(b.report.stats.startTime));
const tests = new Map();
// An interrupted runner may never flush its JSON reporter. Preserve its completed
// line results as weaker evidence, without inventing observations/screenshots.
const initialLog = `${directory}/browser-run.txt`;
if (fs.existsSync(initialLog)) {
 const text = fs.readFileSync(initialLog,'utf8');
 for(const match of text.matchAll(/\b(ok|x)\s+\d+[^\r\n]*route failure boundary: (\/admin[^\s]*)/g)) {
  const title = `route failure boundary: ${match[2]}`;
  tests.set(title,{title,status:match[1]==='ok'?'passed':'failed',errors:[],attachments:[],file:initialLog,logOnly:true});
 }
}
function visit(suite, file) {
 for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) {
  const result = test.results.at(-1);
  if (result) {
   const previous=tests.get(spec.title);
   tests.set(spec.title, {title:spec.title, status:result.status, errors:result.errors ?? [], attachments:result.attachments ?? [], file, history:previous?[...(previous.history??[]),{status:previous.status,report:previous.file,logOnly:!!previous.logOnly}]:[]});
  }
 }
 for (const child of suite.suites ?? []) visit(child,file);
}
for (const {file,report} of reports) for (const suite of report.suites) visit(suite,file);
// Removed/renamed scenarios remain historical evidence, not current failures or
// passes. Discover titles without starting a browser or the web server.
const discovery = JSON.parse(execFileSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--config', 'playwright.admin-audit.config.ts', '--list', '--reporter=json'], { encoding:'utf8', maxBuffer:20*1024*1024, windowsHide:true }));
const currentTitles = new Set();
function discover(suite) {
 for(const spec of suite.specs??[]) currentTitles.add(spec.title);
 for(const child of suite.suites??[]) discover(child);
}
for(const suite of discovery.suites??[]) discover(suite);
const retiredTests = [...tests.values()].filter(test=>!currentTitles.has(test.title));
for(const test of retiredTests) tests.delete(test.title);
const pending = 'pending';
const pages = matrix.pages.map(source => ({route:source.route, redirect:source.redirect, components:source.components,
 crud:{create:pending,read:pending,update:pending,delete:pending},validation:pending,loading:pending,error:pending,empty:pending,permissions:{ui:pending,backend:pending},modals:pending,detail:pending,
 locales:Object.fromEntries(['nl','en','de','fr'].map(locale=>[locale,pending])),responsive:pending,smoke:pending,evidence:[],gaps:[]}));
const page = route => pages.find(row=>row.route===route);
const passed = title => tests.get(title)?.status === 'passed';
function mark(route,title,apply) {
 const test = tests.get(title); if (!test) return;
 const row = page(route); row.evidence.push({title,status:test.status,report:test.file,attachments:test.attachments});
 if (test.status === 'passed') apply(row); else row.gaps.push(`${title}: ${test.status}`);
}
const locales = ['nl', 'en', 'de', 'fr'];
let smokeWithViewports = 0;
for (const row of pages) for (const locale of locales) {
 const title = `${locale === 'nl' ? '' : `${locale}: `}route failure boundary: ${row.route}`;
 mark(row.route,title,row=>{
  if (locale === 'nl') row.smoke=tests.get(title).logOnly?'partial: initial NL smoke passed in interrupted run; settled-state rerun pending':'pass: NL, injected 503, no JS errors, loading settled';
  row.locales[locale]='smoke only';
  const attachment = tests.get(title).attachments.find(item=>item.name==='route-observation');
  let observation;
  if (attachment?.path && fs.existsSync(attachment.path)) observation=JSON.parse(fs.readFileSync(attachment.path,'utf8'));
  else if (attachment?.body) observation=JSON.parse(Buffer.from(attachment.body,'base64').toString());
  if (!observation) return;
  if (locale === 'nl') {
   row.observation=observation;
   if (observation.injectedErrorVisible) row.error=row.redirect?'partial: redirect destination displayed injected 503':'pass: injected 503 visible';
   else row.gaps.push('Injected service error was not visible verbatim; generic/fallback handling needs review.');
  }
  if (observation.viewports?.length) {
   smokeWithViewports++;
   row.locales[locale] = 'partial: locale preserved and no raw translation keys in main content under 503 fixture';
   row.responsive = `partial: 503 fixture at ${observation.viewports.join('/')}px`;
  }
 });
 if (locale === 'nl' && row.smoke===pending && tests.has(title)) row.smoke=`failed: ${tests.get(title).status}`;
}
for (const locale of ['nl','en','de','fr']) {
 mark('/admin',`${locale}: dashboard sidebar and KPI responsive evidence`, row=>{row.locales[locale]='pass: shell/dashboard fixture';row.responsive='partial: dashboard 390,1280,1536; sidebar expanded/collapsed and mobile drawer';});
 mark('/admin/facturen/nieuw/handmatig',`${locale}: manual invoice fields remain inside the viewport at mobile and desktop widths`,row=>{row.locales[locale]='partial: locale renders, fields/viewport verified; wording quality not established';row.responsive='partial: manual form 390/1280';});
}
for (const locale of ['nl','en','de','fr']) mark('/admin/audit', locale+': audit loading empty error recovery and technical dialog copy', row=>{
 row.locales[locale]='partial: loading, empty, error recovery and nine technical detail labels';
 row.loading='pass: held audit request displays localized loading label';
 row.empty='pass: localized empty audit list';
 row.error='pass: 503 surfaced, retry recovers populated audit list';
 row.modals='partial: technical detail expansion and nine localized labels';
});
mark('/admin/leveranciers/[id]', 'supplier mapping loading and retry recover from a failed request', row => {
 row.loading = 'partial: held mapping request displays loading label';
 row.error = 'partial: mapping 503, repeated failure and retry recovery verified';
 row.empty = 'partial: retry shows the empty mapping state';
 row.locales.fr = 'partial: mapping loading, error, retry and empty state';
});
for (const route of ['kassa','kalender','audit']) mark(`/admin/${route}`,`${route}: empty page renders without overflow or JavaScript errors`,row=>{row.responsive='partial: empty fixture 390/1440';row.empty='pass: empty fixture renders';});
mark('/admin/kassa','populated kassa POS, analytics charts and address grids stay inside the viewport',row=>{row.responsive='pass: populated POS/analytics/address grids 390/1280/1536';row.detail='partial: analytics + cart + customer address grids';});
mark('/admin/kassa/dagafsluiting','AdminSplitLayout start sidebar (cash close) holds populated history at lg and xl',row=>{row.responsive='pass: populated split-start 390/1280/1536';row.crud.read='partial: populated cash closure history fixture';});
mark('/admin/facturen/templates/editor','DocumentZoneEditor loaded zones and drag stay inside the viewport',row=>{row.responsive='pass: populated zone editor 390/1280/1536';row.detail='partial: loaded zones + drag';});
mark('/admin/audit','audit detail modal wraps long before/after values without page overflow',row=>{row.responsive='pass: populated audit diff modal 390/1280/1536';row.modals='partial: long before/after diff modal';});
mark('/admin/facturen/nieuw/handmatig','manual invoice retains entered data when save fails, and submits cents once',row=>{row.crud.create='partial: correct cents payload once, failed-save retention; success pending';row.error='pass: failed save visible and form retained';});
mark('/admin/facturen/nieuw/handmatig','an invoice viewer cannot open the create form through a deep link',row=>row.permissions.ui='partial: invoice.view cannot open create form');
mark('/admin/audit','an admin cannot open the super-admin audit page directly',row=>row.permissions.ui='partial: admin denied super-admin page');
mark('/admin/kalender','calendar empty state and provider error with retry render in the browser',row=>{row.empty='pass: empty regular hours';row.error='pass: 503/retry/recovery';});
mark('/admin/calculator/pricing','employee reaches filtered rules, saves cents, and reloads the updated tariff',row=>{row.crud.read='pass: fixture filtered tariff';row.crud.update='pass: fixture cents save/reload';row.modals='partial: deep-link edit modal/save/close';});
mark('/admin/calculator/pricing','read-only employee sees tariffs without mutation controls or a deep-link modal',row=>row.permissions.ui='partial: pricing.view hides mutations and deep-link modal');
for(const allowed of [true,false])mark('/admin/calculator/pricing',`public Winterstalling pricing link respects pricing.update (${allowed})`,row=>row.permissions.ui+=`; public tariff edit link checked with pricing.update=${allowed}`);
for (const locale of locales) mark('/admin/calculator/pricing', `${locale}: pricing edit fields translate and fit at mobile and desktop widths`, row => {
 row.locales[locale] = 'partial: four translated edit fields verified in the browser';
 row.responsive = 'partial: populated pricing edit modal at 390/1280/1536';
});
for(const write of [false,true]) mark('/admin/klanten',`customer list write controls and create deep link (${write})`,row=>row.permissions.ui='partial: customer read-only/write controls and create intent');
mark('/admin/klanten','customer loading empty validation and create modal retain data then save',row=>{
 row.loading='pass: held request shows skeleton';row.empty='pass: empty customer list';row.validation='partial: required name blocks POST, 422 surfaced, form retained';row.error='pass: 422 and retry';row.crud.create='pass: stateful HTTP fixture create/list readback; database persistence pending';row.crud.read='pass: created fixture visible after refetch';row.modals='partial: create, validation failure, save and close';row.responsive='partial: populated validation modal 390/1280';row.locales.nl='partial: customer create/validation';
});
for(const write of [false,true]) mark('/admin/boten',`boat list write controls and create deep link (${write})`,row=>row.permissions.ui='partial: boat read-only disables create/delete; write opens create intent');
mark('/admin/boten','boat loading empty validation create and delete retain data then mutate',row=>{
 row.loading='pass: held request shows skeleton';row.empty='pass: empty boat list';row.validation='partial: required name blocks POST, 422 surfaced, form retained';row.error='pass: 422 and retry';row.crud.create='pass: stateful HTTP fixture create/list readback; database persistence pending';row.crud.read='pass: created fixture visible after refetch';row.crud.delete='pass: confirm modal delete/list empty readback; database persistence pending';row.modals='partial: create, validation failure, delete confirm';row.responsive='partial: populated validation modal 390/1280';row.locales.nl='partial: boat create/validation';
});
for (const locale of locales.slice(1)) {
 mark('/admin/klanten', `${locale}: customer loading empty validation and create modal retain data then save`, row => {
  row.locales[locale] = 'partial: customer empty state, create dialog and display of fixture validation';
  row.responsive = 'partial: customer validation modal at 390/1280/1536';
 });
 mark('/admin/boten', `${locale}: boat loading empty validation create and delete retain data then mutate`, row => {
  row.locales[locale] = 'partial: boat empty state, create and delete dialogs and display of fixture validation';
  row.responsive = 'partial: boat validation modal at 390/1280/1536';
 });
}
mark('/admin/boten/[id]','boat detail update modal saves and read-only hides mutations',row=>{
 row.crud.update='pass: fixture PATCH name save/reload';row.crud.read='pass: dossier fixture detail';row.permissions.ui='partial: boats.write hides edit/transfer';row.modals='partial: edit modal save/close';row.detail='partial: dossier heading reflects update';
});
for(const write of [false,true]) mark('/admin/leveranciers',`supplier list write controls and create deep link (${write})`,row=>row.permissions.ui='partial: products.write disables create/edit; write opens create intent');
mark('/admin/leveranciers','supplier loading empty validation create and update retain data then mutate',row=>{
 row.loading='pass: held request shows skeleton';row.empty='pass: empty supplier list';row.validation='partial: required name blocks POST, 422 surfaced, form retained';row.error='pass: 422 and retry';row.crud.create='pass: stateful HTTP fixture create/list readback; maps default_purchase_ledger';row.crud.read='pass: created fixture visible after refetch';row.crud.update='pass: fixture edit modal PATCH/list readback';row.crud.delete='pending: API delete exists; no list delete control';row.modals='partial: create, validation failure, edit';row.responsive='partial: populated validation modal 390/1280';row.locales.nl='partial: supplier create/validation';
});
for (const locale of ['nl', 'en', 'de', 'fr']) {
 mark('/admin/leveranciers', `${locale}: supplier list loading, repeated failure, empty state and required field`, row => {
  row.locales[locale] = 'partial: heading, loading, error, retry, empty state and create dialog';
  row.loading = 'pass: held list request shows loading label';
  row.error = 'pass: repeated list 503 surfaces error and retry recovers';
  row.empty = 'pass: retry renders the empty list';
  row.validation = 'partial: create dialog blocks missing name';
  row.modals = 'partial: localized create dialog and required name';
 });
}
for(const write of [false,true]) mark('/admin/producten',`product list write controls and create deep link (${write})`,row=>row.permissions.ui='partial: products.write disables create/delete; deep-link create gated');
mark('/admin/producten/nieuw',`product list write controls and create deep link (false)`,row=>row.permissions.ui='partial: RequireAuth redirects create deep-link without products.write');
mark('/admin/producten/nieuw','product empty validation create and delete retain data then mutate',row=>{
 row.validation='partial: required name blocks POST, 422 surfaced, form retained';row.error='pass: 422 and retry';row.crud.create='pass: stateful HTTP fixture create';row.responsive='partial: create form 390/1280';row.locales.nl='partial: product create/validation';
});
mark('/admin/producten','product empty validation create and delete retain data then mutate',row=>{
 row.empty='pass: empty product list';row.crud.read='pass: created fixture visible after list refetch';row.crud.delete='pass: confirm modal delete/list empty readback';row.modals='partial: delete confirm';
});
for (const [route, title] of [
 ['/admin/kassa','populated kassa POS, analytics charts and address grids stay inside the viewport'],
 ['/admin/kassa/dagafsluiting','AdminSplitLayout start sidebar (cash close) holds populated history at lg and xl'],
 ['/admin/facturen/templates/editor','DocumentZoneEditor loaded zones and drag stay inside the viewport'],
 ['/admin/audit','audit detail modal wraps long before/after values without page overflow'],
]) {
 for (const target of route==='/admin/kassa' ? [route,'/admin/kassa/analytics'] : [route]) {
  for (const sidebar of ['expanded','collapsed']) mark(target, title+' [sidebar '+sidebar+']', row=>{
   row.sidebarEvidence ??= [];
   row.sidebarEvidence.push(sidebar);
   row.responsive='partial: populated '+sidebar+' sidebar verified; both desktop states required';
   if(target==='/admin/kassa/dagafsluiting') row.crud.read='partial: six populated cash-closure history rows';
   if(target==='/admin/facturen/templates/editor') row.detail='partial: loaded extraction zones and drag interaction';
   if(target==='/admin/kassa') row.detail='partial: populated cart, payment and customer address modal';
   if(target==='/admin/kassa/analytics') row.crud.read='partial: populated payment series and long method labels';
   if(target==='/admin/audit') row.modals='partial: long before/after diff modal';
  });
  if (page(target).sidebarEvidence?.length === 2) page(target).responsive='pass: populated 390/1280/1536; desktop sidebar expanded and collapsed';
 }
}
const backend = [
 {file:'../_audit/admin-layout-backend.xml',route:'/admin/calculator/pricing',scope:'pricing CRUD, validation, read-only denial, durable SQLite readback and audit'},
 {file:'../_audit/admin-customer-permissions.xml',route:'/admin/klanten',scope:'customer reader list/detail allowed; create/update/block/unblock/login-link/impersonation/recompute/delete denied'},
 {file:'../_audit/admin-boat-permissions.xml',route:'/admin/boten',scope:'boat reader list/detail/dossier allowed; create/update/transfer/delete denied; writer durable create/update/delete'},
 {file:'../_audit/admin-supplier-permissions.xml',route:'/admin/leveranciers',scope:'supplier reader list/detail allowed; create/update/delete denied; writer durable create/update/delete'},
 {file:'../_audit/admin-product-permissions.xml',route:'/admin/producten',scope:'product reader list/detail allowed; create/update/delete denied; writer durable create/update/delete'},
];
const gateFile=`${directory}/final-gates.json`;
const gateCodes=fs.existsSync(gateFile)?JSON.parse(fs.readFileSync(gateFile,'utf8').replace(/^\uFEFF/,'')):{};
const gateKey=route=>({ '/admin/klanten':'customerPermissions', '/admin/calculator/pricing':'pricingPermissions', '/admin/boten':'boatPermissions', '/admin/leveranciers':'supplierPermissions', '/admin/producten':'productPermissions' }[route]);
for(const item of backend) if(fs.existsSync(item.file)) {
 const xml=fs.readFileSync(item.file,'utf8');const failures=/<failure\b|<error\b/.test(xml); const cases=(xml.match(/<testcase\b/g)??[]).length;
 item.status=cases&&!failures?'passed':'failed';item.cases=cases;
 const code=gateCodes[gateKey(item.route)];
 if(code!==undefined&&code!==0)item.status='failed';
 if(item.status==='passed') {
  page(item.route).permissions.backend=`partial: ${item.scope}`;
  if(item.route==='/admin/boten') page('/admin/boten/[id]').permissions.backend=`partial: ${item.scope}`;
  if(item.route==='/admin/producten') page('/admin/producten/nieuw').permissions.backend=`partial: ${item.scope}`;
 }
 else page(item.route).gaps.push(`Backend ${item.file}: ${item.status}`);
}
for(const row of pages) {
 applyApplicability(row, applicability(matrix.pages.find(source => source.route === row.route)));
 if(row.applicability.kind === 'redirect')row.gaps.push('Redirect destination requires its own verification; no CRUD or state coverage inherited.');
 if(row.route.includes('[id]')) row.gaps.push('Populated detail, missing record, ownership and every detail action remain unverified unless explicitly listed.');
 if(Object.values(row.crud).includes(pending))row.gaps.push('Pending CRUD operations require isolated backend fixtures and durable readback.');
 if(row.validation===pending)row.gaps.push('Field/server validation not exercised for this route.');
 if(row.loading===pending)row.gaps.push('Delayed loading state not exercised; waiting for settled content is not loading-state verification.');
 if(row.permissions.ui===pending||row.permissions.backend===pending)row.gaps.push('Full button/action/entity permission matrix remains open.');
}
const environmentProblems=[];
if (!reports.length) environmentProblems.push('No retained admin browser JSON reports are available in this checkout. Zero credited passes means evidence is unavailable locally; it does not invalidate historical runs or establish new failures. Restore the original reports or rerun the suites before relying on historical coverage counts.');
if(fs.existsSync(initialLog) && /memory allocation|out of memory|paging file/i.test(fs.readFileSync(initialLog,'utf8'))) environmentProblems.push('Initial broad browser run exhausted host memory. Later frozen-source runs supplied completed reports; earlier partial logs remain in attempt history.');
for(const file of fs.readdirSync(directory).filter(file=>/^batch-\d+\.txt$/.test(file))) if(!fs.existsSync(`${directory}/${file.replace('.txt','-results.json')}`)) environmentProblems.push(`${file}: no completed JSON report; no scenario coverage credited.`);
const images=[];
function collectImages(folder) {
 for(const entry of fs.readdirSync(folder,{withFileTypes:true})) {
  if(entry.name==='snapshot') continue;
  const file=`${folder}/${entry.name}`;
  if(entry.isDirectory())collectImages(file);else if(file.endsWith('.png'))images.push(file);
 }
}
collectImages(directory);
for(const row of pages) {
 row.screenshots=[];
 for(const evidence of row.evidence.filter(item=>item.status==='passed')) {
  const root=evidence.report.replace(/-results\.json$/,'');
  const locale=evidence.title.split(':')[0];
  row.screenshots.push(...images.filter(file=>file.startsWith(root+'/') && (
   evidence.title.includes('dashboard sidebar') && file.includes('dashboard-sidebar-and-KPI') && path.basename(file).startsWith(locale+'-') ||
   evidence.title.includes('manual invoice fields') && new RegExp(`^${locale}-\\d+\\.png$`).test(path.basename(file)) ||
   evidence.title.includes('empty page renders') && new RegExp(`^${row.route.split('/').at(-1)}-\\d+\\.png$`).test(path.basename(file)) ||
   evidence.title.startsWith('customer loading empty') && path.basename(file).startsWith('customer-validation-')
  )));
  row.screenshots.push(...evidence.attachments.filter(item=>item.contentType==='image/png' && item.path).map(item=>item.path.replaceAll('\\','/')));
 }
 row.screenshots=[...new Set(row.screenshots)];
}
const contractsLog=fs.existsSync(`${directory}/contracts.txt`)?fs.readFileSync(`${directory}/contracts.txt`,'utf8'):'';
const i18nLog=fs.existsSync(`${directory}/i18n-tests.txt`)?fs.readFileSync(`${directory}/i18n-tests.txt`,'utf8'):'';
const contractCases=Number(contractsLog.match(/(\d+) passed/)?.[1]??0);
const verificationGates={
 typecheck:{status:gateCodes.typecheck===0?'passed':'pending/failed',evidence:`${directory}/typecheck-final.txt`},
 contracts:{status:contractCases>0&&!/\b[1-9]\d* failed/.test(contractsLog)?'passed':'pending/failed',cases:contractCases,evidence:`${directory}/contracts.txt`},
 translationAuditor:{status:/\bfail\s+0\b/.test(i18nLog)?'passed':'pending/failed',evidence:`${directory}/i18n-tests.txt`},
};
const coverageGates=fs.existsSync(directory+'/coverage-gates.json')?JSON.parse(fs.readFileSync(directory+'/coverage-gates.json','utf8')):{};
Object.assign(verificationGates,coverageGates);
const persistence = { status:'pending', scope:'Production/deployed environment remains unverified; intercepted HTTP tests cannot establish persistence.' };
const liveRoutes = new Map([
 ['customer creation persists and the generated readable link opens the created record', '/admin/klanten'],
 ['boat create, edit and delete enforce permissions and persist through reload', '/admin/boten'],
 ['supplier create and edit enforce write permission and persist through browser reload', '/admin/leveranciers'],
 ['supplier mapping enforces write permission and persists SKU and keyword after reload', '/admin/leveranciers/[id]/[slug]'],
]);
const liveManifests = fs.readdirSync(directory)
 .filter(name => /^live-(latest|filtered-[0-9a-f]{12})\.json$/.test(name))
 .map(name => JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')))
 .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt));
const latestScenarios = new Map();
for (const manifest of liveManifests) {
 if (manifest.mockedApplicationHttp !== false || !fs.existsSync(manifest.report)) continue;
 const report = JSON.parse(fs.readFileSync(manifest.report, 'utf8'));
 function findLive(suite) {
  for(const spec of suite.specs??[]) for(const test of spec.tests??[]) {
   const result=test.results.at(-1);
   const route = liveRoutes.get(spec.title);
   if (route && result && result.status !== 'skipped' && !latestScenarios.has(spec.title)) {
    latestScenarios.set(spec.title, {
     route, title: spec.title, status: result.status, attachments: result.attachments ?? [],
     report: manifest.report, database: manifest.database,
    });
   }
  }
  for(const child of suite.suites??[]) findLive(child);
 }
 for(const suite of report.suites??[]) findLive(suite);
}
const observations = [...latestScenarios.values()].filter(observation =>
 observation.status === 'passed' && observation.attachments.some(item => item.name === 'database-persistence'));
persistence.attempts = [...latestScenarios.values()].map(({ route, title, status, report }) => ({ route, title, status, report }));
let mappingEvidence;
let supplierEvidence;
let boatEvidence;
if (observations.length) {
  Object.assign(persistence, { status: 'passed: isolated local deployment only', observations });
  for (const observation of observations) {
   const row = page(observation.route);
   row.persistence = { status:persistence.status, report:observation.report, database:observation.database, observations:[observation] };
   row.evidence.push(observation);
   if (observation.route === '/admin/boten') {
    boatEvidence = observation;
    row.crud.create = 'pass: browser POST, list reload and direct database readback';
    row.crud.read = 'pass: populated list and readable dossier link';
    row.crud.delete = 'pass: browser DELETE, list reload, API 404 and direct soft-delete readback';
    row.permissions.ui = 'partial: reader create and delete disabled; writer creates and deletes';
    row.permissions.backend = 'partial: reader POST/DELETE return 403; writer POST/DELETE succeed';
    const detail = page('/admin/boten/[id]/[slug]');
    detail.evidence.push(observation);
    detail.persistence = row.persistence;
    detail.crud.read = 'pass: readable dossier shows the created boat';
    detail.crud.update = 'pass: browser PATCH, dossier reload, API and database readback';
    detail.detail = 'partial: readable dossier and persisted name update';
    detail.modals = 'partial: opens, saves and closes the edit dialog';
    detail.permissions.ui = 'partial: edit hidden for reader; writer opens and submits';
    detail.permissions.backend = 'partial: reader PATCH returns 403; writer PATCH succeeds';
   }
   if (observation.route === '/admin/leveranciers') {
    supplierEvidence = observation;
    row.crud.create = 'pass: browser POST, reload and direct database readback';
    row.crud.read = 'pass: populated list and readable detail link';
    row.crud.update = 'pass: browser PATCH, reload, API and direct database readback';
    row.validation = 'partial: HTTP 422 for payment terms over 365, error shown and form retained';
    row.modals = 'partial: create and edit, invalid submit, cancel, save and close';
    row.detail = 'partial: readable detail link displays updated name and ledger account';
    row.permissions.ui = 'partial: reader create/edit disabled and create intent blocked; writer creates and edits';
    row.permissions.backend = 'partial: reader POST/PATCH return 403; writer POST/PATCH succeed';
    row.responsive = 'partial: populated supplier list and edit dialog at 390/1280/1536, both desktop sidebar states';
   }
   if (observation.route === '/admin/leveranciers/[id]/[slug]') {
    mappingEvidence = observation;
    row.crud.create = 'partial: product mapping persisted after browser reload and direct database readback';
    row.crud.read = 'partial: supplier detail and saved product mapping verified';
    row.detail = 'partial: populated supplier detail and product mapping';
    row.empty = 'partial: empty mapping table verified';
    row.validation = 'partial: required product message and retained SKU in all four locales';
    row.modals = 'partial: localized mapping dialog, required product, successful submit and close';
    row.permissions.ui = 'partial: product mapping create control hidden for reader and visible for writer';
    row.permissions.backend = 'partial: reader POST returns 403, writer POST returns 201';
    row.responsive = 'partial: populated mapping table at 390/1280/1536 with both desktop sidebar states; modal at 390';
    for (const locale of Object.keys(row.locales)) row.locales[locale] = 'partial: mapping empty state, dialog title and required product validation';
   }
  }
}
const actions=actionInventory(matrix.pages);
const supplierListSource = 'src/app/[locale]/admin/leveranciers/page.tsx';
const supplierMappingSource = 'src/app/[locale]/admin/leveranciers/[id]/page.tsx';
const boatActions = {
 'src/app/[locale]/admin/boten/page.tsx': [
  ['onClick={() => setShowCreate(true)}', 'open create boat dialog', 'boats.write', null, 'disabled', 'opened the create dialog'],
  ['<form onSubmit={onCreate}>', 'create boat', 'boats.write', 'POST', 'disabled', 'created a boat and verified persistence'],
  ['onClick={() => setDeleteTarget(boat.id)}', 'open boat delete confirmation', 'boats.delete', null, 'disabled', 'opened the confirmation and completed the delete workflow'],
  ['onConfirm={async () => {', 'delete boat', 'boats.delete', 'DELETE', 'disabled', 'deleted a boat and verified soft-delete persistence'],
 ],
 'src/app/[locale]/admin/boten/[id]/page.tsx': [
  ['onClick={() => setShowEdit(true)}', 'open edit boat dialog', 'boats.write', null, 'hidden', 'opened the edit dialog'],
  ['<form onSubmit={onSave}>', 'update boat', 'boats.write', 'PATCH', 'hidden', 'updated a boat and verified persistence'],
 ],
};
for (const action of actions) {
 const source = action.source.file.replaceAll('\\', '/');
 const boatAction = boatActions[source]?.find(([signal]) => action.source.text.includes(signal));
 if (boatAction) {
  const [, classification, permission, method, visibility, execution] = boatAction;
  Object.assign(action, { classification, permission });
  if (boatEvidence) {
   action.uiVisibility = `pass: reader control ${visibility}; writer control usable`;
   action.directApiDenial = method ? `pass: reader ${method} returned 403` : 'n/a: opening the dialog sends no mutation request';
   action.authorizedExecution = `pass: writer ${execution}`;
   action.evidence = boatEvidence;
  }
  continue;
 }
 if (source === supplierListSource) {
  const signal = action.source.text;
  if (signal.includes('onClick={openCreate}')) action.classification = 'open create supplier dialog';
  else if (signal.includes('onClick={() => openEdit(row)}')) action.classification = 'open edit supplier dialog';
  else if (signal.includes('onSubmit={onSubmit}')) action.classification = 'create or edit supplier';
  else continue;
  action.permission = 'products.write';
  if (supplierEvidence) {
   const submits = action.classification === 'create or edit supplier';
   action.uiVisibility = 'pass: reader controls are disabled; writer can use both dialogs';
   action.directApiDenial = submits ? 'pass: reader POST and PATCH returned 403' : 'n/a: opening the dialog sends no mutation request';
   action.authorizedExecution = submits ? 'pass: writer created and edited; both changes survived reload' : 'pass: writer opened the dialog';
   action.evidence = supplierEvidence;
  }
  continue;
 }
 if (source !== supplierMappingSource) continue;
 if (action.source.text.includes('onClick={() => setShowMap(true)}')) action.classification = 'open product mapping dialog';
 else if (action.source.text.includes('onSubmit={onCreateMapping}')) action.classification = 'create product mapping';
 else continue;
 action.permission = 'products.write';
 if (mappingEvidence) {
  action.uiVisibility = 'pass: reader cannot open the dialog; writer can';
  if (action.classification === 'create product mapping') {
   action.directApiDenial = 'pass: read-only POST returned 403';
   action.authorizedExecution = 'pass: authorized POST returned 201 and survived reload';
  } else {
   action.directApiDenial = 'n/a: opening the dialog does not send a mutation request';
   action.authorizedExecution = 'pass: writer opened the localized dialog';
  }
  action.evidence = mappingEvidence;
 }
}
fs.writeFileSync(`${directory}/action-matrix.json`,JSON.stringify({boundary:'Source-discovered action candidates; classify navigation/filter/export/mutation before sign-off. No permission coverage is inferred from page-level passes.',actions},null,2)+'\n');
const copyAuditJson = execFileSync(process.execPath, ['scripts/check-admin-i18n.mjs', '--json'], {
 encoding:'utf8', maxBuffer:20*1024*1024, windowsHide:true,
});
const copyAudit = JSON.parse(copyAuditJson);
fs.writeFileSync(`${directory}/i18n.json`, copyAuditJson);
const result={retiredTests,copyReview:copyAudit?.reviewSummary,actions,persistence,generatedAt:new Date().toISOString(),boundary:'The admin audit browser suite intercepts HTTP; backend permission tests use SQLite in memory. Separate real-browser persistence evidence, when present below, uses an isolated local Laravel/Next deployment and file-backed SQLite. Browser smoke proves neither CRUD persistence nor complete localization. Pending is unverified. Source signal counts are not test passes.',environmentProblems,verificationGates,browserTests:[...tests.values()],backend,pages};
fs.writeFileSync(`${directory}/verification.json`,JSON.stringify(result,null,2)+'\n');
const short=verificationLabel;
const rows=pages.map(row=>`| \`${row.route}\` | ${short(row.smoke)} | ${['create','read','update','delete'].map(key=>`${key[0].toUpperCase()}:${short(row.crud[key])}`).join(' ')} | ${short(row.validation)} | ${short(row.loading)} / ${short(row.error)} / ${short(row.empty)} | ${short(row.permissions.ui)} / ${short(row.permissions.backend)} | ${short(row.modals)} / ${short(row.detail)} | ${Object.entries(row.locales).filter(([,v])=>v!==pending).map(([k])=>k).join(', ')||'pending'} | ${short(row.responsive)} |`);
const customGridComplete=['/admin/kassa','/admin/kassa/dagafsluiting','/admin/facturen/templates/editor','/admin/audit'].every(route=>page(route).sidebarEvidence?.length===2);
const executed=[...tests.values()];
fs.writeFileSync('ADMIN_VERIFICATION.md',`# Admin page-by-page verification\n\nGenerated ${result.generatedAt}. ${pages.length} routes.\n\n${result.boundary}\n\nBrowser results: ${executed.filter(t=>t.status==='passed').length} passed, ${executed.filter(t=>t.status!=='passed').length} failed/interrupted latest test observations. This is scenario coverage, not complete page sign-off. Reports, exact test names, screenshots/traces, per-route observations and gaps are in [verification.json](artifacts/admin-audit/verification.json).\n\nReproduce: \`node scripts/audit-admin-pages.mjs\`, \`node scripts/verify-admin-batches.mjs\`, then \`node scripts/report-admin-verification.mjs\`. Each small batch restarts Next to bound memory and retains its own report. Remove only the specific report for a changed scenario before rerunning it; existing passing evidence is reused. Run backend permission suites separately.\n\n## Backend permission evidence\n\n${backend.map(item=>`- ${item.route}: **${item.status??'pending'}**, ${item.cases??0} tests; ${item.scope}. Evidence: \`${item.file}\`.`).join('\n')}\n\n## Route matrix\n\nCRUD letters are create/read/update/delete. n/a has a reviewed route-specific reason in verification.json; unreviewed checks remain pending. Action candidates and three independent permission obligations are recorded in [action-matrix.json](artifacts/admin-audit/action-matrix.json). L/E/E = loading/error/empty. Permissions = browser UI/backend. Modal/detail and locales show partial scenarios only; full descriptions are in the JSON ledger.\n\n| Route | NL 503 smoke | CRUD | Validation | L/E/E | Permissions UI/API | Modal/detail | Browser locales | Responsive |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n\n## Open release gaps\n\n- Page-by-page verification remains incomplete across the ${pages.length}-route ledger. Apply CRUD, validation, loading/error/empty, modal and detail checks where relevant; review applicability individually for redirects, hubs and routes without CRUD.\n- Permissions are partially covered by UI checks and backend tests for selected customer, boat, supplier, product and pricing actions. A complete action-level permission matrix remains unverified.\n- Responsive evidence remains incomplete across all pages. Dashboard scenarios exercise desktop sidebar expanded/collapsed states and mobile widths; selected populated workflows also have checks. These scenarios do not establish every-page coverage.\n- All five custom-grid patterns now have populated responsive checks recorded in [layout policy](ADMIN_LAYOUT_PATTERNS.md). ${customGridComplete?'The populated scenarios now verify applicable desktop expanded/collapsed sidebars at 1280/1536; mobile is checked at 390.':'The desktop expanded/collapsed sidebar requirement remains open where both states lack passing evidence.'}\n- Browser localization remains incomplete. Four-locale checks cover selected surfaces, including the dashboard and manual invoice form; they do not cover all admin pages or establish wording quality.\n- Copy review remains open. Hardcoded and English-identical candidates in \`artifacts/admin-audit/i18n.json\` require review; legitimate names, units and shared terminology are not automatically translation defects.\n- No provider or production database effects are tested. Backend denial evidence does not prove every control is hidden, and hidden controls do not prove backend authorization.\n`);
console.log(`${pages.length} route rows; ${executed.length} browser scenarios; ${backend.filter(item=>item.status==='passed').length} backend suites passed.`);
if(environmentProblems.length) {
 const markdown=fs.readFileSync('ADMIN_VERIFICATION.md','utf8');
 fs.writeFileSync('ADMIN_VERIFICATION.md',markdown.replace('## Backend permission evidence',`## Environment history\n\n${environmentProblems.map(note=>`- ${note}`).join('\n')}\n\n## Backend permission evidence`));
}
const verified=executed.filter(test=>test.status==='passed'&&!test.logOnly).length;
const logOnly=executed.filter(test=>test.status==='passed'&&test.logOnly).length;
const failures=executed.filter(test=>test.status!=='passed').length;
let markdown=fs.readFileSync('ADMIN_VERIFICATION.md','utf8').replace(/Browser results:[^\n]+/,`Browser results: **${verified} completed browser scenarios passed**, ${logOnly} earlier log-only smoke passes, ${failures} latest failures/interrupted observations. Log-only passes remain partial evidence. This is scenario coverage, not complete page sign-off.`);
markdown=markdown.replace('Remove only the specific report for a changed scenario before rerunning it; existing passing evidence is reused.', 'Passing batches are reused when the source fingerprint matches. Set `ADMIN_AUDIT_GREP` to run a focused set by test title and retain its report alongside the batch results.');
markdown=markdown.replace('## Route matrix',`## Route matrix\n\nThe four-locale 503 suite has passed ${smokeWithViewports} of ${pages.length * locales.length} route and locale combinations with viewport checks at 390, 1280 and 1536px. The permissions matrix contains ${actions.length} source candidates, of which ${actions.filter(action => action.classification === 'needs review').length} still require classification.`);
markdown=markdown.replace('## Backend permission evidence',`## Verification gates\n\n${Object.entries(verificationGates).map(([name,gate])=>`- ${name}: **${gate.status}** ([log](${gate.evidence})).`).join('\n')}\n\n## Backend permission evidence`);
const persistenceReports = observations.map(({ route, title, report }) =>
 `- \`${route}\` — ${title}. [Browser report](<${path.relative(process.cwd(), report).replaceAll('\\', '/')}>).`);
for (const { route, title, status, report } of persistence.attempts.filter(item => item.status !== 'passed')) {
 persistenceReports.push(`- \`${route}\` — ${title} (${status}). [Browser report](<${path.relative(process.cwd(), report).replaceAll('\\', '/')}>).`);
}
markdown=markdown.replace('## Verification gates',`## Persistence evidence\n\n**${persistence.status}**. ${persistence.scope}\n\n${persistenceReports.join('\n') || 'Run \`node scripts/test-global-ux-live.mjs\`.'}\n\n## Verification gates`);
markdown=markdown.replace('## Verification gates','## Changes made\n\n- Follow extracted component imports and preserve file/line source evidence for every route.\n- Gate customer list mutations, handlers and create deep links with `customers.write`, alongside direct API denial tests.\n- Use native `[id]/[slug]` pages instead of the redundant middleware self-proxy; all five aliases are rechecked. Authentication and no-cache handling remain in place.\n- Hide the closed mobile drawer from keyboard navigation, contain focus, support Escape and restore focus; translate sidebar controls.\n- Translate 88 French shell/dashboard strings and assert real French copy in the browser. Check bounded dynamic settings keys and collect hardcoded/English-identical copy for review.\n- Standardize the document split layout and shrinkable chart tracks. Keep five header KPIs at `2xl`, documented in [layout patterns](ADMIN_LAYOUT_PATTERNS.md).\n\n## Verification gates');
markdown+='\n## Browser screenshots\n\nOnly screenshots from passing scenarios are listed; failed-run traces remain in the JSON ledger.\n\n';
for(const row of pages.filter(row=>row.screenshots.length)) markdown+=`- \`${row.route}\`: ${row.screenshots.map((file,index)=>`[${path.basename(file)}](${file.includes(' ') ? '<'+file+'>' : file})`).join(', ')}\n`;
markdown+='\n## Copy review decisions\n\nExact candidate decisions and reasons: `scripts/admin-copy-decisions.json`. Current classifications: '+JSON.stringify(copyAudit?.reviewSummary??{})+'. Fixed candidates no longer appear in the current queue; historical translate decisions remain recorded. Run `node scripts/check-admin-i18n.mjs --strict-copy` to fail on untranslated or unreviewed candidates.\n';
markdown+='\n## Localization limits\n\nFrench shell, dashboard, customer, boat and pricing copy includes reviewed translations. The browser suite generates NL/EN/DE/FR 503 smoke scenarios for every route in the inventory. A passing smoke scenario verifies the URL, document language, absence of raw keys in main content and layout at 390/1280/1536px. Workflow evidence for populated data, dialogs and validation is recorded separately. `artifacts/admin-audit/i18n.json` retains the remaining copy candidates.\n';
const recovered=executed.filter(test=>test.status==='passed'&&test.history?.some(attempt=>attempt.status!=='passed'));
if(recovered.length)markdown+='\n## Rechecked failures\n\nEarlier failures are retained in the JSON attempt history and original reports. Latest results are shown in the route matrix.\n\n'+recovered.map(test=>`- ${test.title}: passed on recheck; earlier report(s): ${test.history.filter(item=>item.status!=='passed').map(item=>`[${path.basename(item.report)}](${item.report})`).join(', ')}.`).join('\n')+'\n';
// Refreshing the inventory/report does not rerun the retained browser evidence.
const unclassifiedActions = actions.filter(action => action.classification === 'needs review').length;
markdown = markdown.replace(/## Open release gaps\n[\s\S]*?(?=\n## |$)/, `## Open release gaps

All six gaps remain open. This report refreshes source and copy counts; retained browser/backend results are historical evidence, not a fresh workflow run.

### Page-specific regression coverage

The current source contains ${pages.length} admin routes. Applicable CRUD, validation, loading, empty, error, modal and detail scenarios remain pending or partial in the route matrix. Intercepted HTTP smoke tests do not establish these workflows or database persistence.

### Action-level permissions

The source inventory contains ${actions.length} action candidates, with ${unclassifiedActions} awaiting classification. Each applicable action requires independent UI visibility, direct API denial and authorized execution evidence. Selected customer, boat, supplier, product and pricing evidence does not close the remaining obligations.

### Responsive workflows

Selected custom-grid workflows have populated checks at 390, 1280 and 1536px, including both desktop sidebar states where applicable; see [layout policy](ADMIN_LAYOUT_PATTERNS.md). Equivalent checks with realistic data remain pending for other forms, tables, modals and detail views.

### Browser localization

Retained four-locale 503 smoke evidence covers ${smokeWithViewports} of ${pages.length * locales.length} route–locale combinations. This verifies a subset of error and viewport behavior. Localized populated content, dialogs, validation, empty and error states require broader route-level coverage.

### Copy classification

The fresh audit checked ${copyAudit.callCount} translation calls: ${copyAudit.missing.length} missing/empty entries and ${copyAudit.unresolved.length} unresolved runtime patterns. It records ${copyAudit.reviewSummary.intentional} intentional decisions, ${copyAudit.reviewSummary.translate} outstanding translate decisions and ${copyAudit.reviewSummary.unreviewed} unreviewed candidates. Strict-copy remains ${copyAudit.reviewSummary.translate || copyAudit.reviewSummary.unreviewed || copyAudit.missing.length ? 'failing' : 'passing'}. Every remaining candidate requires a copy decision or fix; see [candidate evidence](artifacts/admin-audit/i18n.json).

### Live mutation persistence

Selected isolated Laravel/Next browser tests cover customer, boat, supplier, supplier-mapping and shortcut mutations. Remaining applicable mutations require UI execution, Laravel response, persisted readback and browser reload evidence. Deployed-environment persistence remains unverified.
`);
fs.writeFileSync('ADMIN_VERIFICATION.md',markdown);
