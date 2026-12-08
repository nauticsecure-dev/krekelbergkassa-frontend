import { test, expect } from '@playwright/test';
import { isRichField, safeLink, safeRichHtml } from '../../src/components/cms/rich-text';
import { saveTextDraft } from '../../src/components/cms/text-save';

test('public and preview HTML share the same strict allowlist', () => {
  expect(safeRichHtml('<h2 onclick="bad()">Titel</h2><p><strong>Boot</strong><script>alert(1)</script><img src=x onerror=bad()><a href="javascript:bad()">Link</a></p>'))
    .toBe('<h2>Titel</h2><p><strong>Boot</strong>alert(1)<a>Link</a></p>');
  expect(safeRichHtml('Water & boot\nVolgende regel')).toBe('Water &amp; boot<br>Volgende regel');
  expect(safeRichHtml('<p><a href="/contact?a=1&amp;b=2">Contact</a></p>')).toBe('<p><a href="/contact?a=1&amp;b=2">Contact</a></p>');
  for (const url of ['javascript:alert(1)', 'data:text/html,bad', '//evil.test', '/\\evil.test', 'https://x.test/"onclick="bad']) expect(safeLink(url)).toBe(false);
  for (const url of ['/contact', '#contact', 'https://example.test/?a=1&b=2']) expect(safeLink(url)).toBe(true);
});

test('short labels and subtitles stay plain while prose supports formatting', () => {
  expect(isRichField('long_text', 'home.werf.p1')).toBe(true);
  expect(isRichField('paragraph', 'diensten.faq.1.a')).toBe(true);
  expect(isRichField('long_text', 'home.hero.subtitle')).toBe(false);
  expect(isRichField('short_text', 'home.hero.title')).toBe(false);
  expect(isRichField('rich_text', 'i18n.email.subject')).toBe(false);
  expect(isRichField('short_text', 'i18n.home.werf.p1')).toBe(true);
  expect(isRichField('short_text', 'i18n.globalUx.serviceDetails.winterstalling.description')).toBe(true);
  expect(isRichField('short_text', 'i18n.over.hiswaDesc')).toBe(true);
  expect(isRichField('rich_text', 'home.hero.title')).toBe(false);
  expect(isRichField('short_text', 'i18n.adminNew.invoiceDetail.columns.description')).toBe(false);
});

test('only explicitly selected unedited translations can be replaced', async () => {
  const base = { 'nl-NL': 'Boot', 'en-GB': 'Boat', 'de-DE': 'Boot', 'fr-FR': 'Bateau' };
  const values = { ...base, 'nl-NL': 'Boot onderhouden', 'fr-FR': 'Modification manuelle' };
  let saved: unknown;
  await saveTextDraft({ values, base, source: 'nl-NL', locales: Object.keys(base), autoTranslate: true,
    targetLocales: ['de-DE', 'fr-FR'], translate: async payload => {
      expect(payload.target_locales).toEqual(['de-DE']);
      return { translations: { 'de-DE': 'Boot warten' } };
    }, save: async changed => { saved = changed; }, onTranslated: () => {},
  });
  expect(saved).toEqual({ 'nl-NL': 'Boot onderhouden', 'de-DE': 'Boot warten', 'fr-FR': 'Modification manuelle' });
});
