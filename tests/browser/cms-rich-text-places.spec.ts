import { test, expect } from '../helpers/browser-test';
import { fixture } from '../helpers/cms-text-fixture';

for (const [route, key] of [
  ['/nl', 'home.werf.p1'], ['/nl/diensten', 'diensten.intro'],
  ['/nl/diensten/winterstalling', 'diensten/winterstalling.body'],
  ['/nl/over-ons', 'over-ons.story.p1'], ['/nl/verkoop', 'verkoop.browse.body'],
  ['/nl/contact', 'contact.directions.road.desc'],
]) {
  test(`prose controls available at ${key}`, async ({ page }) => {
    await fixture(page);
    await page.goto(route);
    await page.locator('[data-cms-toggle]').click();
    await page.locator(`[data-cms-block="${key}"] [data-cms-edit]`).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('toolbar', { name: 'Tekstopmaak' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Verbeter met ChatGPT/ })).toBeVisible();
    await expect(dialog.locator('[contenteditable="true"]')).toHaveCount(1);
  });
}

test('All text respects a stored rich field type instead of downgrading to a textarea', async ({ page }) => {
  await fixture(page);
  await page.route('**/admin/cms/content-blocks/i18n.siteCopy.bed33ffdae766260', route => route.fulfill({ json: {
    type: 'rich_text', cms_revision: null, value_by_locale: { 'nl-NL': '<h3>Werf</h3><p>Beschrijving</p>' },
  } }));
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.getByRole('button', { name: 'Alle teksten', exact: true }).click();
  await page.locator('[data-cms-catalog-search]').fill('siteCopy.bed33ffdae766260');
  await page.locator('[data-cms-catalog-key="siteCopy.bed33ffdae766260"]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('toolbar')).toBeVisible();
  await expect(dialog.locator('[data-cms-input] h3')).toHaveText('Werf');
});

test('rich catalogue copy renders as formatting through a translated page fallback', async ({ page }) => {
  const state = await fixture(page);
  state.blocks['i18n.home.werf.p1'] = { page: 'global', values: { 'nl-NL': '<h3>Veilig kranen</h3><p>Tot <strong>30 ton</strong>.</p>' } };
  await page.goto('/nl');
  const field = page.locator('[data-cms-key="home.werf.p1"]');
  await expect(field.locator('h3')).toHaveText('Veilig kranen');
  await expect(field.locator('strong')).toHaveText('30 ton');
});

test('HISWA description uses shared formatting and AI while its heading stays plain', async ({ page }) => {
  await fixture(page);
  await page.goto('/nl/over-ons');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-card="over-ons.hiswa"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('toolbar')).toBeVisible();
  await expect(dialog.locator('input[data-cms-text-input="over-ons.hiswa.title"]')).toBeVisible();
  const input = dialog.getByRole('textbox', { name: 'Beschrijving', exact: true });
  await input.fill('Veilig en zorgvuldig');
  await input.press('ControlOrMeta+A');
  await dialog.getByRole('button', { name: 'Vet', exact: true }).click();
  await expect(input.locator('b, strong')).toHaveText('Veilig en zorgvuldig');
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(true);
  await expect(dialog.getByRole('button', { name: /Verbeter met ChatGPT/ })).toBeVisible();
});

test('FAQ answers share formatting, preview and proposal review without changing questions', async ({ page }) => {
  await fixture(page);
  await page.route('**/admin/settings/faq', route => route.fulfill({ json: {
    cms_revision: 'a'.repeat(64), questions_raw: [{ cat: 'kraan', q: 'Kan mijn boot op de kant?', a: 'Tot 30 ton.', active: true }],
  } }));
  await page.route('**/admin/cms/improve', route => route.fulfill({ json: { text: '<h3>Kranen</h3><p>Tot 30 ton.</p>', warnings: [] } }));
  await page.goto('/nl/faq');
  await page.locator('[data-cms-toggle]').click();
  await page.getByRole('button', { name: 'FAQ inhoud bewerken', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Vraag 1', exact: true })).toHaveJSProperty('tagName', 'INPUT');
  const answer = dialog.getByRole('textbox', { name: 'Antwoord 1', exact: true });
  await expect(answer).toHaveAttribute('contenteditable', 'true');
  await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
  await dialog.getByRole('button', { name: /Maak tekst netjes/ }).click();
  await dialog.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
  await expect(answer.locator('h3')).toHaveText('Kranen');
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(true);
  await expect(dialog.getByRole('textbox', { name: 'Vraag 1', exact: true })).toHaveValue('Kan mijn boot op de kant?');
  await dialog.getByRole('button', { name: 'Voorbeeld', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Kranen', exact: true })).toBeVisible();
});
