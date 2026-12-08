import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, scanSource } from './audit-cms-coverage.mjs';
import { buildRegistry } from './build-cms-registry.mjs';
import { fileURLToPath } from 'node:url';

test('public service groups expand once per canonical ID in every locale', () => {
  const group = 'a1111111-1111-4111-8111-111111111111';
  const report = audit(process.cwd(), [
    { id: 'b1111111-1111-4111-8111-111111111111', slug: 'cms-one', group_id: group },
    { id: 'c1111111-1111-4111-8111-111111111111', slug: 'cms-two', group_id: group },
  ], { '/[locale]/admin/facturen/[id]': [{ params: { id: 'invoice-one' } }, { params: { id: 'invoice-two' } }] });
  const fields = report.required_fields.filter(field => field.key === `catalog.product_group.${group}.title`);
  assert.equal(fields.length, 4);
  assert.ok(fields.every(field => field.source === 'product_group' && field.status === 'UNTESTED'));
  assert.deepEqual(fields.map(field => field.locale).sort(), ['de', 'en', 'fr', 'nl']);
  const invoices = report.route_matrix.filter(row => row.route === '/[locale]/admin/facturen/[id]');
  assert.ok(invoices.length > 0);
  assert.deepEqual([...new Set(invoices.map(row => row.fixture_url))].sort(),
    ['/[locale]/admin/facturen/invoice-one', '/[locale]/admin/facturen/invoice-two']);
  assert.equal(new Set(invoices.map(row => row.id)).size, invoices.length);
  assert.ok(invoices.every(row => row.status === 'UNTESTED'));
  for (const row of report.route_matrix.filter(row => row.state.startsWith('modal:'))) {
    assert.equal(row.state_candidate.id, row.state.slice(6));
  }
});

test('visible hardcoded JSX and translated copy without a binding are detected', () => {
  const result = scanSource('src/example.tsx', `const View = () => <><h1>New uneditable heading</h1><p>{t('example.title')}</p></>`);
  assert.equal(result.findings.filter(item => item.kind === 'hardcoded_jsx').length, 1);
  assert.equal(result.findings.filter(item => item.kind === 'unbound_translation').length, 1);
});
test('bindings keep canonical IDs and start UNTESTED', () => {
  const result = scanSource('src/example.tsx', `const View = () => <><TranslatedText textKey="example.title" /><EditableText blockKey="home.hero" page="home">{t('home.hero')}</EditableText><CompanyText field="email" /></>`);
  assert.deepEqual(result.fields.map(field => field.key), ['i18n.example.title', 'home.hero', 'company.email']);
  assert.ok(result.fields.every(field => field.status === 'UNTESTED'));
  assert.equal(result.findings.length, 0);
});
test('dynamic record values require source review and changes invalidate fingerprints', () => {
  const before = scanSource('src/example.tsx', `const View = () => <h1>{customer.name}</h1>`);
  assert.equal(before.findings[0].kind, 'dynamic_source_review');
  const after = scanSource('src/example.tsx', `const View = () => <h1>{boat.name}</h1>`);
  assert.notEqual(before.findings[0].fingerprint, after.findings[0].fingerprint);
});

test('registry authorizes exact real fields and generated legal/service fields, never arbitrary wildcard keys', () => {
  const registry = buildRegistry(fileURLToPath(new URL('../', import.meta.url)));
  for (const key of ['home.hero.title', 'home.hero.cta_primary.link', 'home.werf.cert_sub', 'over-ons.hiswa.desc',
    'privacy.section.0.body.0', 'diensten/winterstalling.feature.0.title', 'i18n.email.greeting',
    'diensten.faq.faq5.a', 'over-ons.stat.years.value', 'over-ons.value.safe.desc', 'over-ons.timeline.start.year',
    'over-ons.team.3.role', 'verkoop.stat.3.label', 'verkoop.step4.desc']) assert.ok(registry.content_keys.includes(key), key);
  for (const key of ['arbitrary.unregistered', 'home.unregistered_random_field', 'i18n.unregistered_random_field',
    'over-ons.team.400.name', 'verkoop.step400.desc']) assert.ok(!registry.content_keys.includes(key), key);
});

test('specialized dialogs remain visible in the denominator and cannot masquerade as main text editors', () => {
  const result = scanSource('src/example.tsx', '<><EditableHiswaCard/><EditableCertificationBadge/><EditableHeroCta blockKey="home.hero.cta"/><EditableImage blockKey="home.hero.image"/></>');
  assert.equal(result.fields.length, 8);
  assert.ok(result.fields.every(field => field.editor));
  assert.equal(result.fields.filter(field => field.source === 'media_block').length, 2);
});

test('repeaters expand to the exact registered page keys', () => {
  const fields = audit(fileURLToPath(new URL('../', import.meta.url))).required_fields.filter(field => field.locale === 'nl');
  assert.equal(fields.filter(field => field.key === 'verkoop.stat.1.label').length, 1);
  assert.equal(fields.filter(field => field.key === 'verkoop.step4.desc').length, 1);
  assert.equal(fields.filter(field => field.key === 'diensten.faq.faq1.a').length, 1);
  assert.ok(fields.some(field => field.key === 'diensten/winterstalling.faq.0.a'));
});
