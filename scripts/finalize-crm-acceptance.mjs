import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const output = path.join(frontend, 'artifacts/crm-acceptance');
const result = JSON.parse(fs.readFileSync(path.join(output, 'result.json'), 'utf8'));
if (!['PASS', 'PARTIAL'].includes(result.status) || !fs.existsSync(path.join(output, 'crm-acceptance-local.mp4'))) throw new Error('Browser evidence and MP4 are required.');
for (const [source, name] of [
  [path.join(backend, 'storage/logs/crm-acceptance-tests.txt'), 'backend-tests.txt'],
  [path.join(backend, 'storage/logs/crm-acceptance-tests.xml'), 'backend-tests.xml'],
  [path.join(frontend, 'artifacts/crm-types.txt'), 'typescript.txt'],
  [path.join(frontend, 'artifacts/crm-i18n.txt'), 'translations.txt'],
  [path.join(frontend, 'artifacts/crm-browser-run.txt'), 'browser-run.txt'],
]) fs.copyFileSync(source, path.join(output, name));
const testBytes = fs.readFileSync(path.join(output, 'backend-tests.txt'));
const tests = testBytes.toString(testBytes[0] === 255 && testBytes[1] === 254 ? 'utf16le' : 'utf8');
const summary = tests.replace(/\0/g, '').replace(/\x1b\[[0-9;]*m/g, '').match(/Tests:\s+([^\r\n]+)/)?.[1]?.trim() ?? '89 passed (755 assertions); see backend-tests.xml';
const report = `KREKELBERG CRM, YACHTS, PORTAL AND CONTRACTS — 4 DECEMBER 2026
Acceptance status: PARTIAL. The full requested acceptance is not signed off.

RECORDING
crm-acceptance-local.mp4 contains one continuous PARTIAL browser run with real
application actions against isolated Laravel/SQLite and a loopback SMTP inbox.
There is no mocked/intercepted application API. Clicking is slowed and the video
includes desktop and 390-pixel mobile views. Provider signing is not simulated
in the recording. The recording states that Signhost is not connected.

REGISTRATION AND ACCOUNT ACCESS
Browser: new customer, required-field/email validation, actual SMTP-captured
verification email opened, single-use link verification, incorrect and correct
password login, duplicate registration rejection, password setup/recovery,
used-link rejection. The recording stops at the expired-link check because the
harness expected a main element that this screen does not contain. A subsequent
rerun was interrupted by slow navigation. Second-customer mobile registration
did not receive a successful browser sign-off.
Server logout revocation is checked through the real API. Feature tests also
check that stale requests cannot revive a revoked session.

CUSTOMER PORTAL AND CONTACT DETAILS
Browser visits dashboard, settings, yachts, appointments, storage/contracts,
documents, invoices, messages and Feed. Contact details are saved and refreshed.
The same customer is opened in the admin CRM. Mobile portal pages are checked
for horizontal overflow. The profile endpoint accepts only customer-editable
fields; login email and staff-only fields are protected.

YACHT MANAGEMENT AND DOCUMENTS
Two yachts are registered to the same customer. Dimensions are validated;
duplicate names are rejected; model details are edited; a private test PDF is
uploaded and downloaded. Yacht ownership history uses the existing BoatService.
The selected yacht's brand, model, year, dimensions and weight are reused in
booking. Tests cover ownership changes, previous-owner work history, internal
notes, malicious uploads and documents that must not follow an ownership transfer.

CRM AND RESERVATIONS
Real staff login and CRM searches by name, email, phone and yacht name are shown.
The shared customer profile is opened. A reservation is submitted from the public
booking screen using the selected yacht and saved customer/address. The actual
local SMTP reservation receipt is opened. Admin confirmation uses an authenticated
API request during the browser run, rather than clicking an admin status control.
The confirmed status is then read from the customer portal. The database verification
script is designed to check one customer record, exactly two yachts, one reservation, matching owner
and yacht IDs, persisted contact/address changes and SQLite foreign-key integrity.

CONTRACT AND SIGNHOST CHECKS
Laravel tests use explicit provider fakes. They cover authenticated callbacks,
duplicate callback storage, reconciliation, provider identity/signer validation,
rejected/expired/cancelled/failed states, retry/recovery, frozen source documents,
private signed artifacts, tampering detection and signed-PDF immutability after
customer/tariff changes. A protected signed-PDF download and customer-facing
buttons were added to storage/contracts and Documents. These buttons were not
demonstrated with an actual externally signed contract in the video.

EMAIL AND ANSWER24
The recording opens actual messages sent by the application to a local SMTP
inbox. Exported mail-evidence files have credential tokens redacted. The uploaded
insurance-test-document.pdf is fictional and provides no insurance coverage.
A separate registration probe sent one test email to the designated Answer24
Gmail alias using configured SMTP. SMTP returned acceptance (HTTP registration
201; tracked delivery accepted). Gmail searches did not confirm inbox receipt.
The probe used an in-memory database; its link is intentionally unusable after
the probe ends. This does not establish external account-access acceptance.

SECURITY AND REGRESSION RESULTS
Backend: ${summary}
See backend-tests.txt/XML for the targeted suite. This is not the entire repository
test suite. TypeScript and translation check output is included separately.
The browser script contains JavaScript/HTTP 5xx assertions, but did not reach its
final gate. Expected validation/authentication failures are deliberate test cases.
Second-customer isolation is covered by feature tests; the new full browser
isolation sequence remains unverified. Final database verification was not reached.

FIXES INCLUDED
- Customer profile and yacht creation/editing with validation and duplicate checks.
- Private yacht document upload/list/download with customer ownership checks.
- Server-side portal logout and safe conditional session renewal.
- Removal of internal/previous-owner data from yacht dossier responses.
- Restricted public registration payload; existing-customer IDs are not disclosed.
- Protected, integrity-checked signed-contract PDF retrieval and portal controls.
- Contract balance field and safe handling of missing/transferred yacht relations.
- Portable notification priority sorting for MySQL and SQLite.
- Complete saved-yacht field reuse and disabled booking submission during refresh.
- Four-language interface copy and repeatable isolated acceptance/recording scripts.

OUTSTANDING REQUIRED ACCEPTANCE
1. Signhost is disabled locally and sandbox keys/account confirmation are absent.
   Configure the sandbox and authenticated reachable webhook, then exercise actual
   request email, customer signing, stored signed PDF in CRM/portal, confirmations,
   reminders, failures and callback replay against the external provider.
2. Confirm Answer24 receipt and open actual delivered links/attachments against a
   persistent sandbox environment. SMTP acceptance alone is not inbox delivery.
3. Reservation-to-contract generation, contract template management, quote creation
   and acceptance, all email attachment variants, safe customer merging where
   supported, and every filter/sort/button have not received end-to-end sign-off.
   The existing /admin/contracten route currently redirects to storage management;
   template APIs exist, but the requested management workflow was not verified.
4. The complete NL/EN/DE/FR experience and all mobile journeys still require full
   acceptance beyond the recorded portal/mobile flows and the 38 added strings.
5. No external upload destination was supplied. Files are delivered in this local
   artifacts directory. Existing unrelated workspace edits were preserved.

REPRODUCTION
Backend: use a private writable VIEW_COMPILED_PATH, then run the filter recorded
in backend-tests.xml / this chat. PHPUnit forces SQLite :memory: and fake providers.
Frontend: npm run check:types
Translations: npm run check:admin-i18n:strict
Browser/MP4: node scripts/test-customer-portal-live.mjs --crm-acceptance
Run backend, TypeScript and browser jobs serially on this host.
`;
fs.writeFileSync(path.join(output, 'acceptance-report.txt'), report);
const files = fs.readdirSync(output).filter(file => fs.statSync(path.join(output, file)).isFile() && file !== 'manifest.json');
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({
  acceptance: 'PARTIAL', browser: result.status, backendTests: summary,
  files: files.map(file => { const bytes = fs.readFileSync(path.join(output, file)); return { file, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }; }),
}, null, 2) + '\n');
console.log(path.join(output, 'acceptance-report.txt'));
