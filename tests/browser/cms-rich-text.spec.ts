import { test, expect } from '../helpers/browser-test';
import { fixture } from '../helpers/cms-text-fixture';

const original = '<h2>Boot kranen</h2><p>Tot <strong>30 ton</strong> voor {name}.</p><ul><li>Veilig</li></ul><p><a href="/contact">Contact</a></p>';
const proposed = '<h2>Boot veilig kranen</h2><p>Tot <strong>30 ton</strong> voor {name}.</p><ul><li>Veilig</li></ul><p><a href="/contact">Contact</a></p>';

test('ordinary typing preserves the caret through spaces, symbols and formatting', async ({ page }) => {
  await fixture(page);
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true });
  await input.fill('');
  await input.pressSequentially('Boot  & water > test');
  await expect.poll(async () => (await input.innerText()).replace(/\u00a0/g, ' ')).toBe('Boot  & water > test');
  await input.press('Home');
  await input.pressSequentially('Onze ');
  await expect.poll(async () => (await input.innerText()).replace(/\u00a0/g, ' ')).toBe('Onze Boot  & water > test');
  await input.press('End');
  await dialog.getByRole('button', { name: 'Vet', exact: true }).click();
  await input.pressSequentially(' veilig');
  await expect(input.locator('b, strong')).toHaveText(' veilig');
  await dialog.getByRole('button', { name: 'Voorbeeld', exact: true }).click();
  await dialog.getByRole('button', { name: 'Bewerken', exact: true }).click();
  await dialog.getByRole('button', { name: '↶', exact: true }).click();
  await expect(input.locator('b, strong')).toHaveCount(0);
});

for (const mobile of [false, true]) {
  test(`rich editor review, preview and persistence (${mobile ? 'mobile' : 'desktop'})`, async ({ page }, info) => {
    test.setTimeout(180000);
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const state = await fixture(page);
    state.blocks['home.werf.p1'] = { page: 'home', values: { 'nl-NL': original } };
    let saves = 0;
    await page.route('**/admin/cms/content-blocks/home.werf.p1', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { key: 'home.werf.p1', cms_revision: null, value_by_locale: state.blocks['home.werf.p1'].values } });
      saves++;
      state.blocks['home.werf.p1'].values = { ...state.blocks['home.werf.p1'].values, ...route.request().postDataJSON().value_by_locale };
      return route.fulfill({ json: {} });
    });
    let calls = 0;
    await page.route('**/admin/cms/improve', async route => {
      calls++; expect(route.request().postDataJSON().action).toBe('structure');
      return route.fulfill({ json: { text: proposed, warnings: [] } });
    });
    await page.goto('/nl');
    await page.locator('[data-cms-toggle]').click();
    await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('toolbar')).toBeVisible();
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot kranen');
    await dialog.getByRole('button', { name: 'Voorbeeld', exact: true }).click();
    await expect(dialog.locator('[data-cms-preview] strong')).toHaveText('30 ton');
    await dialog.getByRole('button', { name: 'Bewerken', exact: true }).click();
    await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
    await dialog.getByRole('button', { name: /Maak tekst netjes/ }).click();
    await expect(dialog.getByRole('region', { name: 'AI-voorstel' })).toBeVisible();
    expect(saves).toBe(0);
    await dialog.getByRole('region', { name: 'AI-voorstel' }).getByRole('button', { name: 'Annuleren', exact: true }).click();
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot kranen');
    await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
    await dialog.getByRole('button', { name: /Maak tekst netjes/ }).click();
    await dialog.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
    expect(saves).toBe(0); expect(calls).toBe(2);
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot veilig kranen');
    await dialog.getByRole('tab', { name: 'EN', exact: true }).click();
    await dialog.getByRole('tab', { name: 'NL', exact: true }).click();
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot veilig kranen');
    await dialog.getByRole('button', { name: 'Voorbeeld', exact: true }).click();
    await page.screenshot({ path: info.outputPath('rich-editor-preview.png') });
    await dialog.locator('[data-cms-publish]').click();
    await expect(dialog).toHaveCount(0);
    expect(saves).toBe(1);
    await page.reload();
    await expect(page.locator('[data-cms-key="home.werf.p1"] h2')).toHaveText('Boot veilig kranen');
    await expect(page.locator('[data-cms-key="home.werf.p1"] a')).toHaveAttribute('href', '/contact');
  });
}

test('formatting controls, undo, plain fields and AI failure recovery', async ({ page }) => {
  test.setTimeout(180000);
  await fixture(page);
  await page.route('**/admin/cms/improve', route => route.fulfill({ status: 503, json: { message: 'AI tijdelijk niet beschikbaar' } }));
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog'), input = dialog.locator('[data-cms-input]');
  await input.fill('Boot & water');
  await expect(input).toHaveText('Boot & water');
  await input.press('ControlOrMeta+A');
  await dialog.getByRole('button', { name: 'H3', exact: true }).click();
  await expect(input.locator('h3')).toHaveText('Boot & water');
  await dialog.getByRole('button', { name: 'Vet', exact: true }).click();
  await expect(input.locator('b, strong')).toHaveText('Boot & water');
  await dialog.getByRole('button', { name: '↶', exact: true }).click();
  await expect(input.locator('b, strong')).toHaveCount(0);
  await dialog.getByRole('button', { name: '↷', exact: true }).click();
  await expect(input.locator('b, strong')).toHaveText('Boot & water');
  await dialog.getByRole('button', { name: '↶', exact: true }).click();
  for (const heading of ['H2', 'H4']) {
    await input.press('ControlOrMeta+A');
    await dialog.getByRole('button', { name: heading, exact: true }).click();
    await expect(input.locator(heading.toLowerCase())).toHaveText('Boot & water');
  }
  await input.fill('Lijst');
  await input.press('ControlOrMeta+A');
  await dialog.getByRole('button', { name: '• Lijst', exact: true }).click();
  await expect(input.locator('ul li')).toHaveText('Lijst');
  await dialog.getByRole('button', { name: '1. Lijst', exact: true }).click();
  await expect(input.locator('ol li')).toHaveText('Lijst');
  await dialog.getByRole('button', { name: 'Cursief', exact: true }).click();
  await expect(input.locator('i, em')).toHaveText('Lijst');
  await dialog.getByRole('button', { name: 'Link', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Linkadres' }).fill('/contact');
  await dialog.getByRole('button', { name: 'Toepassen', exact: true }).click();
  await expect(input.locator('a')).toHaveAttribute('href', '/contact');
  await input.press('ControlOrMeta+A');
  await dialog.getByRole('button', { name: 'Opmaak wissen', exact: true }).click();
  await expect(input.locator('h2, h3, h4, ul, ol, b, strong, i, em, a')).toHaveCount(0);
  await expect(input).toHaveText('Lijst');
  await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
  await expect(dialog.getByRole('button', { name: /Maak tekst/ })).toHaveCount(2);
  await dialog.getByRole('button', { name: /Maak korter/ }).click();
  await expect(dialog.getByRole('alert')).toContainText('AI tijdelijk niet beschikbaar');
  await input.fill('Handmatig verder');
  await expect(input).toHaveText('Handmatig verder');
  page.on('dialog', dialog => dialog.accept());
  await dialog.getByRole('button', { name: 'Sluiten', exact: true }).click();
  await page.locator('[data-cms-block="home.hero.title"] [data-cms-edit]').click();
  await expect(dialog.getByRole('toolbar')).toHaveCount(0);
  await expect(dialog.locator('textarea[data-cms-input]')).toBeVisible();
});

test('a proposal cannot overwrite newer manual edits', async ({ page }) => {
  await fixture(page);
  await page.route('**/admin/cms/improve', route => route.fulfill({ json: { text: proposed, warnings: [] } }));
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
  await dialog.getByRole('button', { name: /Maak tekst netjes/ }).click();
  await expect(dialog.getByRole('region', { name: 'AI-voorstel' })).toBeVisible();
  const input = dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true });
  await input.fill('Mijn nieuwe tekst');
  await dialog.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('ondertussen gewijzigd');
  await expect(input).toHaveText('Mijn nieuwe tekst');
  await expect(dialog.locator('[data-cms-publish]')).toBeDisabled();
});
