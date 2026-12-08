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

test('CRM acceptance: registration, recovery, two yachts, profile, booking, admin and mobile', async ({ page, baseURL }, testInfo) => {
  const runtime = process.env.PORTAL_LIVE_RUNTIME!;
  const email = 'marieke.vandijk@example.test';
  const password = 'Demo-portal-december-2026';
  const chapters: string[] = [];
  const errors: string[] = [];
  let portalToken = '';
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const banner = document.createElement('div'); banner.textContent = 'LOCAL ACCEPTANCE · isolated SQLite · SMTP capture · Signhost sandbox not connected';
      Object.assign(banner.style, { position: 'fixed', bottom: '0', left: '0', right: '0', zIndex: '2147483647', background: '#102337', color: 'white', padding: '7px 12px', font: '12px Arial', pointerEvents: 'none' });
      document.body.append(banner);
    });
  });
  page.on('pageerror', error => errors.push(error.message.replace(/token=[^\s&]+/g, 'token=[redacted]')));
  page.on('response', response => { if (response.status() >= 500 && response.url().includes('/api/')) errors.push('API ' + response.status() + ' ' + new URL(response.url()).pathname); });
  const pause = () => page.waitForTimeout(1000);
  async function chapter(title: string) { console.log(title); chapters.push(title); await pause(); }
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

  await chapter('02 — Contact details, password setup, refresh and duplicate registration');
  await visit('/nl/dashboard/settings');
  const profile = page.locator('form').filter({ has: page.locator('input[name=street]') });
  for (const [name, value] of Object.entries({ phone: '+31612345679', street: 'Havenstraat', house_number: '12', postal_code: '6041 AB', city: 'Roermond', country: 'NL' })) await profile.locator(`[name=${name}]`).fill(value);
  const savedProfile = response('PUT', '/portal/me'); await profile.getByRole('button', { name: nl.portalAccount.save, exact: true }).click(); expect((await savedProfile).status()).toBe(200);
  await page.reload(); await expect(page.locator('input[name=phone]')).toHaveValue('+31612345679');
  await page.getByLabel('Nieuw wachtwoord (12–72 tekens)', { exact: true }).fill(password);
  await page.getByLabel('Bevestig nieuw wachtwoord', { exact: true }).fill(password);
  const passwordSaved = response('PUT', '/portal/password'); await page.getByRole('button', { name: 'Wachtwoord opslaan', exact: true }).click(); expect((await passwordSaved).status()).toBe(200);
  const oldToken = portalToken;
  await api('POST', 'portal/logout');
  expect((await api('GET', 'portal/me', undefined, oldToken)).status()).toBe(401);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); document.cookie = 'krek_portal_session=; max-age=0; path=/'; });
  await visit('/nl/signup');
  await page.locator('#name').fill('Marieke van Dijk'); await page.locator('#email').fill(email);
  const duplicate = response('POST', '/auth/customer/register'); await page.locator('form button[type=submit]').click(); expect((await duplicate).status()).toBe(409); await pause();
  await visit('/nl/login'); await page.locator('#email').fill(email); await page.locator('#password').fill('incorrect-password');
  const incorrect = response('POST', '/auth/customer/login'); await page.locator('form button[type=submit]').click(); expect((await incorrect).status()).toBe(422); await pause();
  await loginCustomer();

  await chapter('03 — Two yachts, dimension validation, duplicate prevention, edits and private documents');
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
  const boat = await addBoat('Maasparel', 'motor'); await addBoat('Noorderlicht', 'sail');
  await page.reload(); await expect(page.getByRole('button', { name: /Maasparel/ })).toBeVisible(); await expect(page.getByRole('button', { name: /Noorderlicht/ })).toBeVisible();
  expect((await api('POST', 'portal/boats', { name: ' maasparel ', type: 'motor', length_cm: 980, width_cm: 335 })).status()).toBe(422);
  await page.getByRole('button', { name: /Maasparel/ }).click();
  await page.getByRole('button', { name: nl.portalAccount.editBoat, exact: true }).click();
  const yachtDialog = page.getByRole('dialog'); await yachtDialog.locator('[name=model]').fill('Grand Sturdy 32');
  const boatSaved = response('PUT', '/portal/boats/' + boat.id); await yachtDialog.getByRole('button', { name: nl.portalAccount.save, exact: true }).click(); expect((await boatSaved).status()).toBe(200);
  await expect(yachtDialog.getByRole('button', { name: nl.portalAccount.editBoat, exact: true })).toBeVisible();
  writeFileSync(join(runtime, 'insurance-test-document.pdf'), insurancePdf());
  await yachtDialog.locator('input[name=file]').setInputFiles({ name: 'verzekering-maasparel.pdf', mimeType: 'application/pdf', buffer: insurancePdf() });
  const uploaded = response('POST', '/portal/boats/' + boat.id + '/documents'); await yachtDialog.getByRole('button', { name: nl.portalAccount.upload, exact: true }).click();
  const docResponse = await uploaded; expect(docResponse.status()).toBe(201); const document = await docResponse.json();
  await expect(yachtDialog.getByRole('button', { name: 'verzekering-maasparel.pdf', exact: true })).toBeVisible();
  const download = page.waitForEvent('download'); await yachtDialog.getByRole('button', { name: 'verzekering-maasparel.pdf', exact: true }).click(); expect((await download).suggestedFilename()).toBe('verzekering-maasparel.pdf');
  await pause(); await yachtDialog.getByRole('button', { name: nl.adminNew.common.cancel, exact: true }).last().click();

  await chapter('04 — Reservation reuses customer and selected yacht');
  await visit('/nl/kraanafspraak');
  const select = page.locator('select').filter({ has: page.locator(`option[value="${boat.id}"]`) });
  await expect(select).toBeVisible(); await select.selectOption(boat.id);
  await expect(page.getByPlaceholder('Aquila', { exact: true })).toHaveValue('Maasparel');
  await expect(page.getByPlaceholder('Bavaria', { exact: true })).toHaveValue('Linssen');
  await expect(page.getByPlaceholder('Cruiser 34', { exact: true })).toHaveValue('Grand Sturdy 32');
  await expect(page.getByPlaceholder('jan@voorbeeld.nl')).toHaveValue(email);
  await page.locator('#booking-notes').fill('Graag de stuurboord reling controleren.');
  await page.locator('button.aspect-square:enabled').nth(1).click(); await page.getByRole('button', { name: /^\d\d:\d\d$/ }).first().click();
  await page.getByRole('button', { name: nl.crane.submit, exact: true }).click();
  const booked = response('POST', '/portal/booking'); await page.getByRole('dialog').getByRole('button', { name: nl.crane.submit, exact: true }).click();
  const bookingResponse = await booked; expect(bookingResponse.status()).toBe(201); const appointmentId = (await bookingResponse.json()).appointment_id;
  await expect(page.getByRole('heading', { name: 'Uw aanvraag is verzonden' })).toBeVisible(); await pause();
  const receiptLink = await openMail('/dashboard/afspraken?'); await page.goto(receiptLink); await pause();

  await chapter('05 — Every portal section, notifications and mobile layouts');
  for (const route of ['dashboard', 'dashboard/settings', 'dashboard/boten', 'dashboard/afspraken', 'dashboard/stalling', 'dashboard/documenten', 'dashboard/facturen', 'dashboard/berichten', 'feed']) {
    await visit('/nl/' + route); await page.mouse.wheel(0, 450); await pause();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['dashboard', 'dashboard/settings', 'dashboard/boten', 'dashboard/afspraken', 'dashboard/documenten']) {
    await visit('/nl/' + route); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await page.mouse.wheel(0, 400); await pause();
  }
  await page.setViewportSize({ width: 1280, height: 800 });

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
  const confirm = await api('POST', 'appointments/' + appointmentId + '/confirm', {}, staffToken); expect(confirm.status()).toBe(200);
  await loginCustomer(); await visit('/nl/dashboard/afspraken');
  const appointments = await (await api('GET', 'portal/appointments')).json(); expect(appointments.appointments.find((row: {id: string}) => row.id === appointmentId).status).toBe('confirmed');

  await chapter('07 — Password recovery, expired/used link rejection and second customer isolation');
  await page.setViewportSize({ width: 390, height: 844 });
  await api('POST', 'portal/logout'); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); document.cookie = 'krek_portal_session=; max-age=0; path=/'; });
  await visit('/nl/forgot-password'); await page.locator('#email').fill(email);
  const resetRequested = response('POST', '/auth/customer/forgot-password'); await page.locator('form button[type=submit]').click(); expect((await resetRequested).status()).toBe(200);
  const resetLink = await openMail('/forgot-password?'); await page.goto(resetLink);
  await page.locator('input[type=password]').nth(0).fill(password); await page.locator('input[type=password]').nth(1).fill(password);
  const reset = response('POST', '/auth/customer/reset-password'); await page.locator('form button[type=submit]').click(); expect((await reset).status()).toBe(200); await pause();
  expect((await api('POST', 'auth/customer/verify-magic-link', { token: new URL(verificationLink).searchParams.get('token') }, '')).status()).toBe(422);
  await page.goto('/nl/portal/verify?token=expired-safe-test-link'); await pause();
  const secondEmail = 'pieter.devries@example.test';
  await visit('/nl/signup'); await page.locator('#name').fill('Pieter de Vries'); await page.locator('#email').fill(secondEmail);
  const secondRegistration = response('POST', '/auth/customer/register'); await page.locator('form button[type=submit]').click(); expect((await secondRegistration).status()).toBe(201);
  const secondLink = await openMail('/portal/verify?', secondEmail);
  const secondVerified = response('POST', '/auth/customer/verify-magic-link'); await page.goto(secondLink);
  const secondResponse = await secondVerified; expect(secondResponse.status()).toBe(200); await expect(page).toHaveURL(/\/(dashboard|feed)/);
  const secondToken = await page.evaluate(() => localStorage.getItem('krek_portal_session')!);
  for (const route of ['portal/boats/' + boat.id + '/dossier', 'portal/boats/' + boat.id + '/documents/' + document.id, 'portal/appointments/' + appointmentId + '/confirmation']) expect((await api('GET', route, undefined, secondToken)).status()).toBe(404);
  await visit('/nl/dashboard/boten'); await expect(page.getByRole('button', { name: /Maasparel/ })).not.toBeVisible();
  expect(errors).toEqual([]);
  writeFileSync(join(runtime, 'browser.json'), JSON.stringify({ email, boatId: boat.id, documentId: document.id, appointmentId, chapters, consoleErrors: errors, externalSignhost: 'BLOCKED — no sandbox credentials', mail: 'Actual SMTP messages captured locally; external Answer24 delivery not exercised' }, null, 2));
  await page.screenshot({ path: testInfo.outputPath('second-customer.png') });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent('<main style="font:22px/1.6 Arial;max-width:980px;margin:70px auto;color:#102337"><h1>Local CRM acceptance evidence</h1><p>Real browser actions against isolated Laravel and SQLite.</p><p>Passed: registration, SMTP-captured emails, login and recovery, contact edits, two yachts, private documents, reservation, admin CRM search and confirmation, mobile views, and second-customer access checks.</p><p>External Signhost signing remains blocked: sandbox credentials are not configured. Provider failure states and signed-PDF integrity are verified separately in Laravel feature tests.</p><p>Answer24 SMTP relay accepted a separate test email. Inbox receipt is not confirmed. This recording uses a local SMTP inbox.</p></main>');
  await page.waitForTimeout(8000);
});
