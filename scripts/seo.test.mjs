import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source = fs.readFileSync(new URL('../src/lib/seo.ts', import.meta.url), 'utf8')
  .replace("import { locales, type Locale } from '@/i18n/config';", "const locales = ['nl', 'en', 'de', 'fr'] as const; type Locale = typeof locales[number];");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { pageMetadata, publicPath, publicPages, safeJsonLd, businessSchema, languageAlternates, heroImagePreloads, publicCatalogPages } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const seoModule = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;

test('each public page and locale has a unique title, description and self canonical', () => {
  const titles = new Set(), descriptions = new Set();
  for (const locale of ['nl', 'en', 'de', 'fr']) for (const page of publicPages) {
    const meta = pageMetadata(page, locale);
    assert.ok(!titles.has(meta.title.absolute), meta.title.absolute);
    assert.ok(!descriptions.has(meta.description));
    titles.add(meta.title.absolute); descriptions.add(meta.description);
    assert.equal(meta.alternates.canonical, `https://www.krekelberg-nautic.nl/${locale}${page ? '/' + page : ''}`);
    assert.equal(Object.keys(meta.alternates.languages).length, 5);
  }
});

test('CMS hero preloads match responsive picture sources and reject unsafe URLs', () => {
  assert.deepEqual(heroImagePreloads([{key:'home.hero.image',image_url:'javascript:alert(1)'}]), []);
  const result = heroImagePreloads([{key:'home.hero.image',image_url:'https://images.example.test/desktop.webp',src_set:'https://images.example.test/desktop-640.webp 640w',mobile_image_url:'https://images.example.test/mobile.webp',mobile_src_set:'https://images.example.test/mobile-390.webp 390w'}]);
  assert.equal(result.length, 2);
  assert.equal(result[0].media, '(max-width: 767px)');
  assert.equal(result[1].media, '(min-width: 768px)');
  assert.match(result[0].imageSrcSet, /390w/);
  assert.match(result[1].imageSrcSet, /640w/);
  assert.equal(heroImagePreloads([{key:'home.hero.image',image_url:'/img/hero.webp'}])[0].media, undefined);
  assert.equal(heroImagePreloads([{key:'home.hero.image',image_url:'/img/hero.webp'}])[0].href, '/img/hero.webp');
});

test('catalog SEO inventories only valid distinct public service paths and uses localized titles', () => {
  assert.deepEqual(publicCatalogPages([{slug:'onderhoud'},{slug:'onderhoud'},{slug:'../admin'},{slug:'aanvraag'},{slug:null}]), ['diensten/onderhoud']);
  const a = pageMetadata('diensten/onderhoud','fr',null, ['nl','fr'],'nl','Entretien du bateau');
  const b = pageMetadata('diensten/andere-service','fr',null, ['nl','fr'],'nl','Autre service');
  assert.match(a.title.absolute,/Entretien du bateau/);
  assert.notEqual(a.title.absolute,b.title.absolute);
  assert.notEqual(a.description,b.description);
});

test('CMS metadata is rendered, unsafe URLs ignored, and previews remain noindex', () => {
  const previous = process.env.SITE_INDEXABLE;
  try {
    process.env.SITE_INDEXABLE = 'false';
    assert.equal(pageMetadata('contact', 'en', { robots: 'index,follow' }).robots.index, false);
    process.env.SITE_INDEXABLE = 'true';
    const meta = pageMetadata('contact', 'de', { title: 'Custom title', description: 'Custom description', robots: 'noindex,nofollow', canonical_url: 'javascript:alert(1)' });
    assert.equal(meta.title.absolute, 'Custom title');
    assert.equal(meta.description, 'Custom description');
    assert.deepEqual(meta.robots, { index: false, follow: false });
    assert.match(meta.alternates.canonical, /^https:/);
    assert.equal(pageMetadata('', 'nl').robots.index, true);
    assert.deepEqual(Object.keys(languageAlternates('contact', ['en', 'fr'], 'fr')), ['en', 'fr', 'x-default']);
  } finally { if (previous === undefined) delete process.env.SITE_INDEXABLE; else process.env.SITE_INDEXABLE = previous; }
});

test('private routes cannot inherit public metadata and JSON-LD cannot close its script', () => {
  for (const page of ['/nl/admin', '/de/login', '/fr/dashboard', '/en/portal/verify', '/nl/unknown']) assert.equal(publicPath(page), null);
  assert.equal(publicPath('/fr/diensten/winterstalling'), 'diensten/winterstalling');
  const schema = businessSchema({ 'company.name': '</script><script>alert(1)</script>', 'company.phone': '+31 475 315661' });
  assert.equal(schema.telephone, '+31 475 315661');
  assert.equal(schema.address, undefined);
  assert.ok(!safeJsonLd(schema).includes('<'));
  assert.deepEqual(JSON.parse(safeJsonLd(schema)), JSON.parse(JSON.stringify(schema)));
});

test('production sitemap omits noindex pages and disabled languages; preview sitemap is empty', async () => {
  const source = fs.readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8')
    .replace("from '@/lib/seo'", `from '${seoModule}'`)
    .replace("import { readPageSeo, readPublicLocales, readPublicCatalogPages } from '@/lib/seo-server';", `
      const readPublicLocales = async () => ({enabled: ['nl', 'en'], defaultLocale: 'nl'});
      const readPageSeo = async page => page === 'privacy' ? {seo: {robots: 'noindex,follow'}} : null;
      const readPublicCatalogPages = async () => ['diensten/onderhoud', 'diensten/winterstalling'];
    `);
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { default: sitemap } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
  const previous = process.env.SITE_INDEXABLE;
  try {
    process.env.SITE_INDEXABLE = 'false'; assert.deepEqual(await sitemap(), []);
    process.env.SITE_INDEXABLE = 'true';
    const entries = await sitemap();
    assert.equal(entries.length, publicPages.length * 2);
    assert.equal(entries.filter(entry => entry.url.endsWith('/diensten/onderhoud')).length, 2);
    assert.ok(entries.every(entry => !/\/privacy|\/de(?:\/|$)|\/fr(?:\/|$)|\/admin/.test(entry.url)));
    assert.ok(entries.every(entry => Object.keys(entry.alternates.languages).join(',') === 'nl,en,x-default'));
  } finally { if (previous === undefined) delete process.env.SITE_INDEXABLE; else process.env.SITE_INDEXABLE = previous; }
});

test('legal fallbacks are localized while company details and CMS keys remain reusable', async () => {
  const source = fs.readFileSync(new URL('../src/i18n/legal-copy.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { legalFallback } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
  for (const locale of ['en', 'de', 'fr']) {
    for (const page of ['privacy', 'voorwaarden', 'cookies']) {
      assert.notEqual(legalFallback(locale, page, 'title', 'DUTCH FALLBACK', {address: '', phone: ''}), 'DUTCH FALLBACK');
    }
    const body = legalFallback(locale, 'privacy', 'section.0.body.0', '', {address: 'Teststraat 1', phone: '+31 123'});
    assert.ok(body.includes('Teststraat 1'));
    assert.ok(!body.includes('{address}'));
    assert.ok(legalFallback(locale, 'voorwaarden', 'section.2.body.0', '', {address: '', phone: ''}).includes('50%'));
  }
  assert.equal(legalFallback('nl', 'privacy', 'title', 'Goedgekeurde tekst', {address: '', phone: ''}), 'Goedgekeurde tekst');
});
