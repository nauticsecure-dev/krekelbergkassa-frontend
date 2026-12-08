# Admin UI/UX source audit

Generated 2026-12-07 by `node scripts/audit-admin-pages.mjs`. 73 routes.

Conservative local component import/export closure, including modal components. Shared primitives and shell excluded from page signals; see sharedFiles. A module may contain unused exports. Source presence never proves runtime coverage or authorization.

All routes inherit the auth and admin shell from the admin layout. Counts below are source signals, **not browser passes**. Translation issues include unresolved dynamic keys; hardcoded copy is a review queue, including legitimate units and names. State columns record actual JSX use, not an import. Full file/line evidence and component paths: [source matrix](artifacts/admin-audit/source-matrix.json).

See [layout policy](ADMIN_LAYOUT_PATTERNS.md) and [verification ledger](ADMIN_VERIFICATION.md). Regenerate after extracting or moving components.

| Route | Source modules | i18n issues | Copy candidates | Custom grids | State JSX | Permission calls | Modals |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/afspraken` | 21 | 9 | 31 | 0 | Loading, Error, Empty | 11 | 10 |
| `/admin/api-credentials` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 8 |
| `/admin/audit` | 18 | 9 | 31 | 1 | Loading, Error, Empty | 2 | 7 |
| `/admin/beheer/dashboard-shortcuts` | 17 | 9 | 32 | 0 | Loading, Error | 0 | 5 |
| `/admin/beheer` | 4 | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/betalingen` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 6 |
| `/admin/beveiliging` | 17 | 9 | 31 | 0 | Loading, Error | 0 | 5 |
| `/admin/boekhouding` | 17 | 9 | 33 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/boten/[id]/[slug]` | 18 | 9 | 34 | 0 | Loading, Error | 2 | 9 |
| `/admin/boten/[id]` | 17 | 9 | 34 | 0 | Loading, Error | 2 | 9 |
| `/admin/boten` | 18 | 9 | 31 | 0 | Loading, Error, Empty | 3 | 7 |
| `/admin/bundels` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/calculator/history` | redirect | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/calculator` | 17 | 9 | 32 | 0 | — | 0 | 8 |
| `/admin/calculator/pricing` | 17 | 9 | 32 | 0 | Loading, Error, Empty | 2 | 7 |
| `/admin/contracten` | redirect | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/diensten-prijzen` | 3 | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/diensten` | 17 | 9 | 35 | 0 | Loading, Error | 0 | 5 |
| `/admin/documenten` | redirect | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/facturen/[id]` | 19 | 9 | 31 | 0 | Loading, Error | 0 | 11 |
| `/admin/facturen/import/[id]` | 17 | 9 | 35 | 0 | Loading, Error | 0 | 9 |
| `/admin/facturen/import` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 9 |
| `/admin/facturen/nieuw/handmatig` | 17 | 9 | 31 | 0 | Loading, Error | 6 | 5 |
| `/admin/facturen/nieuw` | 17 | 9 | 31 | 0 | Loading | 2 | 5 |
| `/admin/facturen` | 19 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/facturen/templates/editor` | 19 | 9 | 34 | 0 | Loading, Error | 0 | 5 |
| `/admin/facturen/templates/layout` | 17 | 9 | 31 | 0 | Loading, Error | 0 | 5 |
| `/admin/facturen/templates` | 17 | 9 | 36 | 0 | Loading, Error, Empty | 0 | 6 |
| `/admin/financieel` | 3 | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/forms/[id]` | 17 | 9 | 48 | 0 | Loading, Error, Empty | 0 | 8 |
| `/admin/forms` | 17 | 9 | 43 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/gebruikers` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 10 |
| `/admin/incidenten` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/instellingen` | 18 | 9 | 41 | 0 | Loading, Error | 9 | 5 |
| `/admin/kalender` | 21 | 9 | 31 | 0 | Loading, Error, Empty | 5 | 10 |
| `/admin/kassa/analytics` | 18 | 9 | 31 | 1 | Loading | 2 | 6 |
| `/admin/kassa/dagafsluiting` | 17 | 9 | 31 | 0 | Loading, Empty | 0 | 5 |
| `/admin/kassa` | 18 | 9 | 34 | 4 | Loading | 18 | 18 |
| `/admin/klanten/[id]/[slug]` | 20 | 9 | 32 | 0 | Loading, Error, Empty | 2 | 13 |
| `/admin/klanten/[id]` | 19 | 9 | 32 | 0 | Loading, Error, Empty | 2 | 13 |
| `/admin/klanten/[id]/timeline` | 17 | 9 | 32 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/klanten` | 18 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 8 |
| `/admin/leveranciers/[id]/[slug]` | 18 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 6 |
| `/admin/leveranciers/[id]` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 6 |
| `/admin/leveranciers` | 18 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 6 |
| `/admin/makelaardij` | 3 | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/ocr-review` | redirect | 0 | 0 | 0 | — | 0 | 0 |
| `/admin/ocr/templates` | redirect | 0 | 0 | 0 | — | 0 | 0 |
| `/admin` | 18 | 9 | 31 | 0 | — | 5 | 5 |
| `/admin/planning` | 26 | 9 | 32 | 0 | Loading, Error, Empty | 21 | 16 |
| `/admin/product-groepen` | 17 | 9 | 34 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/product-stats` | 17 | 9 | 32 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/producten/[id]/[slug]` | 20 | 9 | 33 | 0 | Loading, Error | 4 | 11 |
| `/admin/producten/[id]` | 19 | 9 | 33 | 0 | Loading, Error | 4 | 11 |
| `/admin/producten/nieuw` | 19 | 9 | 33 | 0 | Error | 2 | 7 |
| `/admin/producten` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 6 |
| `/admin/rapportages` | 17 | 9 | 33 | 0 | Loading, Error | 0 | 5 |
| `/admin/reminders` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/scan-logs` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/stalling/[id]/[slug]` | 19 | 9 | 43 | 0 | Loading, Error, Empty | 2 | 7 |
| `/admin/stalling/[id]` | 18 | 9 | 43 | 0 | Loading, Error, Empty | 2 | 7 |
| `/admin/stalling` | 20 | 9 | 31 | 0 | Loading, Error, Empty | 4 | 12 |
| `/admin/stalling/werfcanvas` | 40 | 9 | 148 | 4 | — | 7 | 5 |
| `/admin/sync` | 17 | 9 | 31 | 0 | — | 0 | 7 |
| `/admin/systeem` | 18 | 9 | 31 | 0 | Loading, Error | 0 | 9 |
| `/admin/systeembeheer` | 19 | 9 | 31 | 0 | Loading, Error | 0 | 9 |
| `/admin/taken` | 20 | 9 | 31 | 0 | Loading, Error, Empty | 2 | 5 |
| `/admin/tarieven/makelaardij` | 17 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 7 |
| `/admin/timeline` | 17 | 9 | 37 | 0 | Loading, Error, Empty | 0 | 6 |
| `/admin/verkopen/[id]` | 18 | 9 | 31 | 0 | Loading, Error | 0 | 5 |
| `/admin/verkopen` | 18 | 9 | 31 | 0 | Loading, Error, Empty | 0 | 5 |
| `/admin/werkorders/[id]` | 19 | 9 | 37 | 0 | Loading, Error | 2 | 10 |
| `/admin/werkorders` | 18 | 9 | 32 | 0 | Loading, Error, Empty | 0 | 6 |
