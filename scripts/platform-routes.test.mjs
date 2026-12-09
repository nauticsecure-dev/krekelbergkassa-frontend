import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageRoute} from './lib/platform-routes.mjs';
test('route groups never become customer URLs; dynamic fixtures are explicit gaps',()=>{
 assert.equal(pageRoute('repo/src/app/[locale]/(site)/page.tsx','fr'),'/fr');
 assert.equal(pageRoute('repo/src/app/[locale]/(portal)/dashboard/boten/page.tsx','de'),'/de/dashboard/boten');
 assert.equal(pageRoute('repo/src/app/[locale]/admin/klanten/[id]/page.tsx','nl'),null);
});
