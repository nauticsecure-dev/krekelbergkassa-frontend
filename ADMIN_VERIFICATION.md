# Admin page-by-page verification

Generated 2026-12-07T02:58:47.614Z. 73 routes.

The admin audit browser suite intercepts HTTP; backend permission tests use SQLite in memory. Separate real-browser persistence evidence, when present below, uses an isolated local Laravel/Next deployment and file-backed SQLite. Browser smoke proves neither CRUD persistence nor complete localization. Pending is unverified. Source signal counts are not test passes.

Browser results: **0 completed browser scenarios passed**, 0 earlier log-only smoke passes, 0 latest failures/interrupted observations. Log-only passes remain partial evidence. This is scenario coverage, not complete page sign-off.

Reproduce: `node scripts/audit-admin-pages.mjs`, `node scripts/verify-admin-batches.mjs`, then `node scripts/report-admin-verification.mjs`. Each small batch restarts Next to bound memory and retains its own report. Passing batches are reused when the source fingerprint matches. Set `ADMIN_AUDIT_GREP` to run a focused set by test title and retain its report alongside the batch results. Run backend permission suites separately.

## Environment history

- No retained admin browser JSON reports are available in this checkout. Zero credited passes means evidence is unavailable locally; it does not invalidate historical runs or establish new failures. Restore the original reports or rerun the suites before relying on historical coverage counts.

## Persistence evidence

**pending**. Production/deployed environment remains unverified; intercepted HTTP tests cannot establish persistence.

Run `node scripts/test-global-ux-live.mjs`.

## Changes made

- Follow extracted component imports and preserve file/line source evidence for every route.
- Gate customer list mutations, handlers and create deep links with `customers.write`, alongside direct API denial tests.
- Use native `[id]/[slug]` pages instead of the redundant middleware self-proxy; all five aliases are rechecked. Authentication and no-cache handling remain in place.
- Hide the closed mobile drawer from keyboard navigation, contain focus, support Escape and restore focus; translate sidebar controls.
- Translate 88 French shell/dashboard strings and assert real French copy in the browser. Check bounded dynamic settings keys and collect hardcoded/English-identical copy for review.
- Standardize the document split layout and shrinkable chart tracks. Keep five header KPIs at `2xl`, documented in [layout patterns](ADMIN_LAYOUT_PATTERNS.md).

## Verification gates

- typecheck: **pending/failed** ([log](artifacts/admin-audit/typecheck-final.txt)).
- contracts: **pending/failed** ([log](artifacts/admin-audit/contracts.txt)).
- translationAuditor: **pending/failed** ([log](artifacts/admin-audit/i18n-tests.txt)).

## Backend permission evidence

- /admin/calculator/pricing: **pending**, 0 tests; pricing CRUD, validation, read-only denial, durable SQLite readback and audit. Evidence: `../_audit/admin-layout-backend.xml`.
- /admin/klanten: **pending**, 0 tests; customer reader list/detail allowed; create/update/block/unblock/login-link/impersonation/recompute/delete denied. Evidence: `../_audit/admin-customer-permissions.xml`.
- /admin/boten: **pending**, 0 tests; boat reader list/detail/dossier allowed; create/update/transfer/delete denied; writer durable create/update/delete. Evidence: `../_audit/admin-boat-permissions.xml`.
- /admin/leveranciers: **pending**, 0 tests; supplier reader list/detail allowed; create/update/delete denied; writer durable create/update/delete. Evidence: `../_audit/admin-supplier-permissions.xml`.
- /admin/producten: **pending**, 0 tests; product reader list/detail allowed; create/update/delete denied; writer durable create/update/delete. Evidence: `../_audit/admin-product-permissions.xml`.

## Route matrix

The four-locale 503 suite has passed 0 of 292 route and locale combinations with viewport checks at 390, 1280 and 1536px. The permissions matrix contains 761 source candidates, of which 750 still require classification.

CRUD letters are create/read/update/delete. n/a has a reviewed route-specific reason in verification.json; unreviewed checks remain pending. Action candidates and three independent permission obligations are recorded in [action-matrix.json](artifacts/admin-audit/action-matrix.json). L/E/E = loading/error/empty. Permissions = browser UI/backend. Modal/detail and locales show partial scenarios only; full descriptions are in the JSON ledger.

| Route | NL 503 smoke | CRUD | Validation | L/E/E | Permissions UI/API | Modal/detail | Browser locales | Responsive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/afspraken` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/api-credentials` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/audit` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/beheer/dashboard-shortcuts` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/beheer` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/betalingen` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/beveiliging` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/boekhouding` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/boten/[id]/[slug]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/boten/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/boten` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/bundels` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/calculator/history` | pending | C:n/a R:n/a U:n/a D:n/a | n/a | n/a / n/a / n/a | pending / pending | n/a / n/a | pending | n/a |
| `/admin/calculator` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/calculator/pricing` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/contracten` | pending | C:n/a R:n/a U:n/a D:n/a | n/a | n/a / n/a / n/a | pending / pending | n/a / n/a | pending | n/a |
| `/admin/diensten-prijzen` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/diensten` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/documenten` | pending | C:n/a R:n/a U:n/a D:n/a | n/a | n/a / n/a / n/a | pending / pending | n/a / n/a | pending | n/a |
| `/admin/facturen/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/import/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/import` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/nieuw/handmatig` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/nieuw` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/facturen` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/templates/editor` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/templates/layout` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/facturen/templates` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/financieel` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/forms/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/forms` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/gebruikers` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/incidenten` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/instellingen` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/kalender` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/kassa/analytics` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/kassa/dagafsluiting` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/kassa` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/klanten/[id]/[slug]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/klanten/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/klanten/[id]/timeline` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/klanten` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/leveranciers/[id]/[slug]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/leveranciers/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/leveranciers` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/makelaardij` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | n/a / n/a | pending | pending |
| `/admin/ocr-review` | pending | C:n/a R:n/a U:n/a D:n/a | n/a | n/a / n/a / n/a | pending / pending | n/a / n/a | pending | n/a |
| `/admin/ocr/templates` | pending | C:n/a R:n/a U:n/a D:n/a | n/a | n/a / n/a / n/a | pending / pending | n/a / n/a | pending | n/a |
| `/admin` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/planning` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/product-groepen` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/product-stats` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/producten/[id]/[slug]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/producten/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/producten/nieuw` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/producten` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/rapportages` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/reminders` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/scan-logs` | pending | C:n/a R:pending U:n/a D:n/a | n/a | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/stalling/[id]/[slug]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/stalling/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/stalling` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/stalling/werfcanvas` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/sync` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/systeem` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/systeembeheer` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/taken` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/tarieven/makelaardij` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/timeline` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/verkopen/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/verkopen` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/werkorders/[id]` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |
| `/admin/werkorders` | pending | C:pending R:pending U:pending D:pending | pending | pending / pending / pending | pending / pending | pending / pending | pending | pending |

## Open release gaps

All six gaps remain open. This report refreshes source and copy counts; retained browser/backend results are historical evidence, not a fresh workflow run.

### Page-specific regression coverage

The current source contains 73 admin routes. Applicable CRUD, validation, loading, empty, error, modal and detail scenarios remain pending or partial in the route matrix. Intercepted HTTP smoke tests do not establish these workflows or database persistence.

### Action-level permissions

The source inventory contains 761 action candidates, with 750 awaiting classification. Each applicable action requires independent UI visibility, direct API denial and authorized execution evidence. Selected customer, boat, supplier, product and pricing evidence does not close the remaining obligations.

### Responsive workflows

Selected custom-grid workflows have populated checks at 390, 1280 and 1536px, including both desktop sidebar states where applicable; see [layout policy](ADMIN_LAYOUT_PATTERNS.md). Equivalent checks with realistic data remain pending for other forms, tables, modals and detail views.

### Browser localization

Retained four-locale 503 smoke evidence covers 0 of 292 route–locale combinations. This verifies a subset of error and viewport behavior. Localized populated content, dialogs, validation, empty and error states require broader route-level coverage.

### Copy classification

The fresh audit checked 2335 translation calls: 0 missing/empty entries and 0 unresolved runtime patterns. It records 135 intentional decisions, 0 outstanding translate decisions and 1420 unreviewed candidates. Strict-copy remains failing. Every remaining candidate requires a copy decision or fix; see [candidate evidence](artifacts/admin-audit/i18n.json).

### Live mutation persistence

Selected isolated Laravel/Next browser tests cover customer, boat, supplier, supplier-mapping and shortcut mutations. Remaining applicable mutations require UI execution, Laravel response, persisted readback and browser reload evidence. Deployed-environment persistence remains unverified.

## Browser screenshots

Only screenshots from passing scenarios are listed; failed-run traces remain in the JSON ledger.


## Copy review decisions

Exact candidate decisions and reasons: `scripts/admin-copy-decisions.json`. Current classifications: {"intentional":135,"translate":0,"unreviewed":1420}. Fixed candidates no longer appear in the current queue; historical translate decisions remain recorded. Run `node scripts/check-admin-i18n.mjs --strict-copy` to fail on untranslated or unreviewed candidates.

## Localization limits

French shell, dashboard, customer, boat and pricing copy includes reviewed translations. The browser suite generates NL/EN/DE/FR 503 smoke scenarios for every route in the inventory. A passing smoke scenario verifies the URL, document language, absence of raw keys in main content and layout at 390/1280/1536px. Workflow evidence for populated data, dialogs and validation is recorded separately. `artifacts/admin-audit/i18n.json` retains the remaining copy candidates.
