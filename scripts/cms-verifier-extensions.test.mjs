import test from 'node:test';
import assert from 'node:assert/strict';
import { mutationAdapter, recordPath } from './lib/cms-mutation-adapters.mjs';
import { routeRecords } from './lib/cms-route-fixtures.mjs';
import { scenarioFor } from './lib/cms-scenarios.mjs';

test('named adapters require UI, version readers and bounded CMS endpoints', () => {
  const adapter = { endpoint: 'content-blocks/{key}', open: '[data-edit]', input: 'textarea',
    save: '[data-save]', loadedRevisionPath: 'cms_revision', savedRevisionPath: 'data.revision' };
  const config = { mutationAdapters: { custom: adapter } };
  assert.equal(mutationAdapter({ key: 'a/b' }, { mutationAdapter: 'custom' }, config).endpoint, 'content-blocks/a%2Fb');
  assert.equal(recordPath({ data: { revision: 42 } }, adapter.savedRevisionPath), 42);
  assert.equal(recordPath({}, adapter.savedRevisionPath), undefined);
  assert.throws(() => mutationAdapter({}, { mutationAdapter: 'missing' }, config), /Unknown/);
  for (const endpoint of ['https://evil.test', '../records', 'records/%2e%2e']) {
    assert.throws(() => mutationAdapter({ key: 'a' }, { mutationAdapter: 'custom' },
      { mutationAdapters: { custom: { ...adapter, endpoint } } }));
  }
  assert.throws(() => mutationAdapter({}, { mutationAdapter: 'custom' },
    { mutationAdapters: { custom: { ...adapter, savedRevisionPath: '' } } }), /savedRevisionPath/);
});

test('dynamic record fixtures encode parameters and cannot silently omit records', () => {
  const route = '/[locale]/admin/records/[id]';
  const config = { routeFixtures: { [route]: [{ params: { id: 'one/two' } }, { params: { id: 'three' } }] } };
  const records = routeRecords(route, config.routeFixtures);
  assert.deepEqual(records.map(record => record.fixture_url), ['/[locale]/admin/records/one%2Ftwo', '/[locale]/admin/records/three']);
  const row = { route, file: 'src/app/[locale]/admin/records/[id]/page.tsx', role: 'guest', state: 'default', locale: 'nl' };
  assert.throws(() => scenarioFor(row, config), /Regenerate/);
  assert.equal(scenarioFor({ ...row, ...records[1] }, config).url, records[1].fixture_url);
  for (const url of ['//evil.test/path', '/\\evil.test', '/[locale]/records/[id]']) {
    assert.throws(() => routeRecords(route, { [route]: url }));
  }
});

test('discovered modal scenarios are reusable across routes but remain role specific', () => {
  const row = { id: 'row-id', route: '/[locale]', file: 'src/app/[locale]/(site)/page.tsx',
    state: 'modal:candidate', role: 'super_admin', state_candidate: { id: 'candidate', file: 'src/components/Example.tsx', component: 'ExampleDialog' } };
  const definition = { actions: [{ click: '#open-example' }], assertions: [{ visible: '#example-dialog' }] };
  const config = { modalScenarios: { 'src/components/Example.tsx:ExampleDialog': { super_admin: definition } } };
  assert.deepEqual(scenarioFor(row, config), { url: row.route, ...definition });
  assert.equal(scenarioFor({ ...row, role: 'guest' }, config), null);
  const override = { excluded: 'Reviewed separately' };
  assert.equal(scenarioFor(row, { ...config, scenarios: { 'row-id': override } }).excluded, override.excluded);
});
