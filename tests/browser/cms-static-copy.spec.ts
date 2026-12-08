import { test, expect } from '../helpers/browser-test';
import { fixture } from '../helpers/cms-text-fixture';

const yardAlt = {
  nl: 'Boot kranen op de werf van Krekelberg Nautic',
  en: 'Lifting a boat at the Krekelberg Nautic yard',
  de: 'Ein Boot wird auf der Werft von Krekelberg Nautic gekrant',
  fr: 'Levage d’un bateau au chantier naval Krekelberg Nautic',
};

for (const locale of ['nl', 'en', 'de', 'fr']) {
  test(`legacy placeholders fall back in customer-visible ${locale} HTML`, async ({ page }) => {
    const state = await fixture(page, false);
    state.blocks['home.werf.p1'] = { page: 'home', values: Object.fromEntries(['nl-NL', 'en-GB', 'de-DE', 'fr-FR'].map(tag => [tag, '<p>UNSAFE {name}</p>'])) };
    await page.goto('/' + locale);
    const prose = page.locator('[data-cms-key="home.werf.p1"]');
    await prose.scrollIntoViewIfNeeded();
    await expect(prose).toBeVisible();
    await expect(prose).not.toContainText('{name}');
    await expect(prose).not.toContainText('UNSAFE');
    await expect(page.locator('[data-cms-edit]')).toHaveCount(0);
    await expect.poll(() => prose.innerText()).not.toBe('');
    const yardImage = page.locator('[data-cms-key="home.werf.image"] img');
    await expect(yardImage).toHaveAttribute('alt', yardAlt[locale as keyof typeof yardAlt]);
    await expect.poll(() => yardImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  });
}

test('placeholder warning identifies the field and blocks publication until corrected', async ({ page }) => {
  const state = await fixture(page);
  state.blocks['home.werf.p1'] = { page: 'home', values: { 'nl-NL': '<p>Vraag ons naar de mogelijkheden. {name}</p>' } };
  let writes = 0;
  await page.route('**/admin/cms/content-blocks/home.werf.p1', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { key:'home.werf.p1', cms_revision:null, value_by_locale:state.blocks['home.werf.p1'].values } });
    writes++;
    return route.fulfill({ json:{} });
  });
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('home.werf.p1 (nl-NL)');
  await dialog.locator('[data-cms-publish]').click();
  expect(writes).toBe(0);
  await dialog.locator('[data-cms-input]').fill('Vraag ons naar de mogelijkheden.');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await dialog.locator('[data-cms-publish]').click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toBe(1);
});
