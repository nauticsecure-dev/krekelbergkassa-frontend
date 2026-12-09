import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import nl from '../../src/i18n/messages/nl.json';

test.skip(process.env.CRM_ACCEPTANCE !== '1', 'Isolated CRM runner required.');

function insurancePdf() {
  const stream = 'BT /F1 18 Tf 50 780 Td (Krekelberg CRM acceptance) Tj 0 -35 Td /F1 12 Tf (TEST DOCUMENT - no insurance coverage) Tj 0 -30 Td (Yacht: Maasparel - Linssen Grand Sturdy 32) Tj 0 -25 Td (Customer: Marieke van Dijk - fictional test data) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n` + offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

test('Fresh single-yacht end-to-end attempt after update', async ({ page, baseURL }, testInfo) => {
  const runtime = process.env.PORTAL_LIVE_RUNTIME!;
  const email = 'marieke.vandijk@example.test';
  const password = 'Demo-portal-december-2026';
  const chapters: string[] = [];
  const errors: string[] = [];
  let portalToken = '';
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const banner = document.createElement('div'); banner.textContent = 'FRESH LOCAL RETEST · one customer / one yacht · local SMTP · Signhost unavailable';
      Object.assign(banner.style, { position: 'fixed', bottom: '0', left: '0', right: '0', zIndex: '2147483647', background: '#102337', color: 'white', padding: '7px 12px', font: '12px Arial', pointerEvents: 'none' });
      document.body.append(banner);
    });
  });
  page.on('pageerror', error => errors.push(error.message.replace(/token=[^\s&]+/g, 'token=[redacted]')));
  page.on('response', response => { if (response.status() >= 500 && response.url().includes('/api/')) errors.push('API ' + response.status() + ' ' + new URL(response.url()).pathname); });
  const pause = () => page.waitForTimeout(1800);
  async function chapter(title: string) { console.log(title); chapters.push(title); writeFileSync(join(runtime,'progress.json'),JSON.stringify({chapters})); await pause(); }
  async function visit(route: string) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    await pause();
  }
  function response(method: string, suffix: string) {
    return page.waitForResponse(r => r.request().method() === method && new URL(r.url()).pathname.endsWith(suffix));
  }
  function inbox() {
    const path = join(runtime, 'mailbox.ndjson');
    return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as { recipients: string[]; message: string }) : [];
  }
  function decode(message: string) {
    return message.replace(/=\r\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/&amp;/g, '&');
  }
  async function openMail(pathPart: string, recipient = email) {
    await expect.poll(() => inbox().filter(mail => mail.recipients.includes(recipient) && decode(mail.message).includes(pathPart)).length).toBeGreaterThan(0);
    const mail = inbox().filter(mail => mail.recipients.includes(recipient) && decode(mail.message).includes(pathPart)).at(-1)!;
    const mime = decode(mail.message);
    writeFileSync(join(runtime, 'mail-evidence-' + recipient.split('@')[0].replace(/[^a-z0-9]/gi, '-') + '-' + inbox().length + '.txt'), mime.replace(/token(?:=|%3D)[^\s"<>&]+/g, 'token=[redacted]'));
    const link = mime.match(new RegExp('https?://[^\\s"<>]+' + pathPart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^\\s"<>]*'))?.[0];
    expect(Boolean(link)).toBe(true);
    const html = mime.match(/<!DOCTYPE[\s\S]*?<\/html>/i)?.[0] ?? '<pre>' + mime.replace(/</g, '&lt;') + '</pre>';
    await page.setContent('<aside style="padding:18px;background:#102337;color:white;font:18px Arial">LOCAL SMTP INBOX — actual application message, no external delivery<br>To: ' + recipient + '</aside>' + html.replace(/token(?:=|%3D)[^\s"<>&]+/g, 'token=[redacted]'));
    await pause(); await page.mouse.wheel(0, 350); await pause();
    return link!;
  }
  async function api(method: string, path: string, data?: unknown, token = portalToken) {
    return page.request.fetch('/api/v1/' + path, { method, headers: { Accept: 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, data });
  }
  async function loginCustomer(pass = password) {
    const staffSession = await page.evaluate(() => localStorage.getItem('krek_session'));
    if (staffSession) {
      await api('POST', 'auth/logout', {}, staffSession);
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      await page.context().clearCookies();
    }
    await visit('/nl/login?role=customer'); await page.locator('#email').fill(email); await page.locator('#password').fill(pass);
    const logged = response('POST', '/auth/customer/login'); await page.locator('form button[type=submit]').click();
    const res = await logged; expect(res.status()).toBe(200);
    await expect(page).toHaveURL(/\/(dashboard|feed)/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('krek_portal_session'))).toBeTruthy();
    portalToken = await page.evaluate(() => localStorage.getItem('krek_portal_session')!);
  }
  await chapter('01 — Public website and new customer registration');
  await visit('/nl'); await page.mouse.wheel(0, 450); await pause();
  await visit('/nl/signup');
  await page.locator('form button[type=submit]').click();
  expect(await page.locator('#name').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
  await page.locator('#name').fill('Marieke van Dijk'); await page.locator('#email').fill('invalid');
  expect(await page.locator('#email').evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true);
  await page.locator('#email').fill(email); await page.locator('#phone').fill('+31612345678');
  const registered = response('POST', '/auth/customer/register'); await page.locator('form button[type=submit]').click();
  expect((await registered).status()).toBe(201); await pause();
  const verificationLink = await openMail('/portal/verify?');
  const verified = response('POST', '/auth/customer/verify-magic-link'); await page.goto(verificationLink);
  const verifiedResponse = await verified; expect(verifiedResponse.status()).toBe(200);
  await expect(page).toHaveURL(/\/(dashboard|feed)/); await pause();
  portalToken = await page.evaluate(() => localStorage.getItem('krek_portal_session')!);


  await chapter('02 — Customer address and password setup');
  await visit('/nl/dashboard/settings');
  const profile=page.locator('form').filter({has:page.locator('input[name=street]')});
  for(const [name,value] of Object.entries({phone:'+31612345679',street:'Havenstraat',house_number:'12',postal_code:'6041 AB',city:'Roermond',country:'NL'})) await profile.locator('[name='+name+']').fill(value);
  const savedProfile=response('PUT','/portal/me'); await profile.getByRole('button',{name:nl.portalAccount.save,exact:true}).click(); expect((await savedProfile).status()).toBe(200);
  await page.getByLabel('Nieuw wachtwoord (12–72 tekens)',{exact:true}).fill(password);
  await page.getByLabel('Bevestig nieuw wachtwoord',{exact:true}).fill(password);
  const passwordSaved=response('PUT','/portal/password'); await page.getByRole('button',{name:'Wachtwoord opslaan',exact:true}).click(); expect((await passwordSaved).status()).toBe(200); await pause();

  await chapter('02 — Calculator using the same yacht length');
  await visit('/nl/diensten');
  const calc=page.locator('#prijsberekening'); await calc.scrollIntoViewIfNeeded();
  await calc.getByRole('textbox',{name:nl.yardPricing.lengthMetres,exact:true}).fill('9,80');
  await pause(); const calculatorText=await calc.innerText();
  writeFileSync(join(runtime,'calculator.json'),JSON.stringify({lengthCm:980,text:calculatorText}));
  await chapter('03 — Create one yacht and verify persistence');
  await visit('/nl/dashboard/boten');
  async function addBoat(name: string, type: string) {
    await page.getByRole('button', { name: nl.portalAccount.addBoat, exact: true }).click();
    const modal = page.getByRole('dialog');
    await modal.locator('[name=name]').fill(name); await modal.locator('[name=type]').selectOption(type);
    await modal.locator('[name=brand]').fill(type === 'motor' ? 'Linssen' : 'Bavaria');
    await modal.locator('[name=length_cm]').fill('0'); await modal.locator('[name=width_cm]').fill('335');
    expect(await modal.locator('[name=length_cm]').evaluate((el: HTMLInputElement) => el.validity.rangeUnderflow)).toBe(true);
    await modal.locator('[name=length_cm]').fill('980'); await modal.locator('[name=draft_cm]').fill('120'); await modal.locator('[name=weight_kg]').fill('8500');
    const saved = response('POST', '/portal/boats'); await modal.getByRole('button', { name: nl.portalAccount.save, exact: true }).click();
    const res = await saved; expect(res.status()).toBe(201); const boat = await res.json(); await expect(modal).not.toBeVisible(); return boat;
  }
  const boat = await addBoat('Maasparel', 'motor');
  await page.reload(); await expect(page.getByRole('button', { name: /Maasparel/ })).toBeVisible();
  expect((await api('POST', 'portal/boats', { name: ' maasparel ', type: 'motor', length_cm: 980, width_cm: 335 })).status()).toBe(422);
  await chapter('04 — Reservation reuses customer and selected yacht');
  await visit('/nl/diensten');
  const bookingCalculator=page.locator('#prijsberekening');
  await bookingCalculator.getByRole('textbox',{name:nl.yardPricing.lengthMetres,exact:true}).fill('9,80');
  await expect(bookingCalculator).toContainText('110,00');
  const loadedSelection=page.waitForResponse(r=>r.request().method()==='GET' && new URL(r.url()).pathname.includes('/booking-selections/'));
  await bookingCalculator.getByRole('button',{name:nl.nav.bookCrane,exact:true}).click();
  await expect(page).toHaveURL(/kraanafspraak\?selection=/);
  expect((await loadedSelection).status()).toBe(200);
  await pause();
  const select = page.locator('select').filter({ has: page.locator(`option[value="${boat.id}"]`) });
  await expect(select).toBeVisible(); await select.selectOption(boat.id);
  await expect(page.getByPlaceholder('Aquila', { exact: true })).toHaveValue('Maasparel');
  await expect(page.getByPlaceholder('Bavaria', { exact: true })).toHaveValue('Linssen');

  await expect(page.getByPlaceholder('jan@voorbeeld.nl')).toHaveValue(email);
  await page.locator('#booking-notes').fill('Graag de stuurboord reling controleren.');
  await page.locator('button.aspect-square:enabled').nth(1).click(); await page.getByRole('button', { name: /^\d\d:\d\d$/ }).first().click();
  await page.getByRole('button', { name: nl.crane.submit, exact: true }).click();
  const booked = response('POST', '/portal/booking'); await page.getByRole('dialog').getByRole('button', { name: nl.crane.submit, exact: true }).click();
  const bookingResponse = await booked; expect(bookingResponse.status()).toBe(201); const appointmentId = (await bookingResponse.json()).appointment_id;
  await expect(page.getByRole('heading', { name: 'Uw aanvraag is verzonden' })).toBeVisible(); await pause();
  writeFileSync(join(runtime,'record-ids.json'),JSON.stringify({email,boatId:boat.id,appointmentId}));
  const receiptLink = await openMail('/dashboard/afspraken?'); await page.goto(receiptLink); await pause();

  await chapter('06 — Admin CRM search, shared customer data and reservation confirmation');
  await api('POST', 'portal/logout'); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); document.cookie = 'krek_portal_session=; max-age=0; path=/'; });
  const staff = JSON.parse(readFileSync(join(runtime, 'staff.json'), 'utf8'));
  await visit('/nl/login?role=manager'); await page.locator('#email').fill(staff.email); await page.locator('#password').fill(staff.password);
  const staffLogin = response('POST', '/auth/login'); await page.locator('form button[type=submit]').click();
  const staffResponse = await staffLogin; expect(staffResponse.status()).toBe(200);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('krek_session'))).toBeTruthy();
  const staffToken = await page.evaluate(() => localStorage.getItem('krek_session')!);
  expect(Boolean(staffToken)).toBe(true);
  await visit('/nl/admin/klanten');
  for (const term of ['Marieke', email, '+31612345679', 'Maasparel']) {
    await page.getByPlaceholder(nl.adminNew.customers.searchPlaceholder).fill(term);
    await expect(page.getByText('Marieke van Dijk', { exact: true }).first()).toBeVisible(); await pause();
    const result = await api('GET', 'customers?search=' + encodeURIComponent(term), undefined, staffToken); expect(result.status()).toBe(200); expect(JSON.stringify(await result.json())).toContain(email);
  }
  const customerData = await (await api('GET', 'customers?search=' + encodeURIComponent(email), undefined, staffToken)).json();
  const customerId = customerData.data[0].id;
  await visit('/nl/admin/klanten/' + customerId); await expect(page.getByText('Marieke van Dijk', { exact: true }).first()).toBeVisible(); await page.mouse.wheel(0, 500); await pause();
  writeFileSync(join(runtime,'record-ids.json'),JSON.stringify({email,customerId,boatId:boat.id,appointmentId}));
  const confirm = await api('POST', 'appointments/' + appointmentId + '/confirm', {}, staffToken); expect(confirm.status()).toBe(200);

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
