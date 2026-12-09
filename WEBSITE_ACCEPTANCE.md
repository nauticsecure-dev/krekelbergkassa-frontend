# Local website verification — 3 December 2026

The existing Next.js website and Laravel inline CMS were retained. Video recording is excluded at the user's request. This is a local verification record, not production acceptance.

## Run the project

The current local setup uses the existing WAMP Apache/PHP server for Laravel, with `API_PROXY_TARGET=http://localhost/krekelbergkassa/krekelbergkassa-backend/public` in the local frontend environment. Run `npm run dev` from this directory and open <http://localhost:3030/nl>. Keep WAMP running. The existing local MySQL database is used for the interactive website. Automated backend tests force an in-memory SQLite database and fake external providers.

The initial single-process PHP development listener became unresponsive under concurrent audit requests. A separate port 8001 instance was checked, then the frontend was pointed at the already available WAMP deployment. No production settings or credentials were changed. For an alternative setup, run `php artisan serve --host=127.0.0.1 --port=8000` from the backend and explicitly set `API_PROXY_TARGET=http://127.0.0.1:8000` before restarting Next.

SEO environment configuration (server variables):

```dotenv
SITE_URL=https://www.krekelberg-nautic.nl
SITE_INDEXABLE=false
```

Keep indexing disabled on local and staging hosts. Set `SITE_INDEXABLE=true` **only on the approved public production deployment**, then restart/rebuild as applicable. Verify the production origin, `/robots.txt`, `/sitemap.xml` and the rendered page metadata after deployment. Search-engine exclusion does not provide access control; protect staging at the hosting layer as well.

## Fixes

- Added Make longer and Rewrite alongside the existing writing actions, preserving the existing review/apply/retry/cancel workflow.
- Provider errors return safe, actionable messages. Malformed/non-string AI responses cannot produce a type error. Writing output uses JSON mode; translations use a strict locale-to-string schema after a real provider returned nested objects.
- The five agreed writing actions preserve the source's HTML structure, numeric facts, placeholders and link targets. Length instructions distinguish shortening from expansion. Suggestions still require employee review and a separate save/publication.
- Connected existing CMS SEO values to server-rendered titles, descriptions, Open Graph metadata and canonical URLs, with localized fallbacks and hreflang for enabled languages.
- Added sitemap and robots routes, default preview noindex behavior and private-route noindex protection. The sitemap covers the fourteen existing public routes in `src/lib/seo.ts`; newly introduced custom catalog routes must also be added to that inventory before claiming full coverage.
- Added EN/DE/FR fallbacks for the three legal pages while keeping all existing CMS keys and the supplied Dutch terms. These are translations of existing copy, not a verification of the terms or business approval.
- Chat loading now respects the existing `show_chat` setting and is deferred until page load.
- Anonymous CMS requests without a JSON Accept header now return JSON 401 instead of failing while looking for a nonexistent Laravel login route.
- Fixed the French mobile header overflow by using the compact logo below the small-screen breakpoint; localized the default storage CTA.
- Improved gold-button contrast, associated contact labels with their controls, corrected contact/service heading levels and restored the missing manifest icon files by rendering the existing favicon.
- Fixed an early captured install prompt causing a server/client hydration mismatch; the prompt remains captured but its control appears only after mounting.

## Reproduce verification

Frontend, with the local project running:

```powershell
npm run check:types
npm run check:cms-registry
node --test scripts/seo.test.mjs
node node_modules/@playwright/test/cli.js test --config playwright.acceptance.config.ts
```

Use `ACCEPTANCE_OUTPUT_DIR` and `ACCEPTANCE_REPORT` to retain separate artifacts for focused reruns. Browser editor and contact-routing tests use intercepted fixtures; the public page sweep and anonymous write probes use the running real local API. Fixture persistence is not evidence of database persistence; Laravel tests cover database publication, locale isolation, validation, permissions and media persistence separately.

Backend:

```powershell
New-Item -ItemType Directory -Force storage/framework/acceptance-views | Out-Null
$env:VIEW_COMPILED_PATH = Join-Path (Get-Location) 'storage/framework/acceptance-views'
php -d memory_limit=512M vendor/phpunit/phpunit/phpunit --filter 'Cms|Contact|HomeHero|Hiswa|ImageProcessor' --log-junit storage/logs/website-acceptance-junit.xml
```

The separate view directory avoids Windows access-denied errors when replacing pre-existing compiled views owned by a different account. PHP's default 128 MB limit was insufficient for the image-processing tests. These are test runtime settings, not disabled application checks.

Real AI integration probes (use configured provider credentials, generate suggestions only, never save or publish):

```powershell
php scripts/verify-writing-assistant.php
php scripts/verify-writing-assistant.php --translation-only
```

The probe is restricted to Laravel's `local` environment. Its report is `artifacts/website-acceptance/writing-provider.json`. AI output still needs employee review; deterministic guards do not prove every prose claim is correct.

`node scripts/verify-local-enquiry.mjs` creates a clearly labelled mobile test enquiry only when `.env` declares `MAIL_MAILER=log`. It verifies the real 201 response and inspects the rendered log email's recipient, reply-to and message. It does not prove external delivery.

## External acceptance still required

- Approved content/reference website comparison, including conflicting boat-stock claims and seeded company-registration/banking placeholders in the local database.
- Production URL inventory and historical 301 redirect requirements; no previous-site URL export was supplied.
- Delivery to the real intended mailbox and opening the received message. The local mailer logs messages.
- Production Super Admin session, content approval, deployment verification and protection of the actual staging host.
- Google Search Console and GA4 access/configuration; no authorized properties were supplied or inspected.
- Production performance measurements. Development-server Lighthouse results must not be presented as production scores.

Final local results and Lighthouse observations are recorded in `artifacts/website-acceptance/RESULTS.md`.
