import { test, expect } from '../helpers/browser-test';
import { fixture } from '../helpers/cms-text-fixture';

const original = '<h2>Boot kranen</h2><p>Tot <strong>30 ton</strong> op afspraak.</p><ul><li>Veilig</li></ul><p><a href="/contact">Contact</a></p>';
const proposed = '<h2>Boot veilig kranen</h2><p>Tot <strong>30 ton</strong> op afspraak.</p><ul><li>Veilig</li></ul><p><a href="/contact">Contact</a></p>';

test('Word paste keeps separate paragraphs and discards document styles', async ({ page }) => {
  await fixture(page);
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog'), input = dialog.locator('[data-cms-input]');
  await expect(input).toHaveAttribute('contenteditable', 'true');
  await expect(input).toBeEditable();
  await input.fill('');
  const pasteEvidence = await input.evaluate(element => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'Bootonderhoud\r\nTot 30 ton.\r\nContact');
    clipboardData.setData('text/html', '<p class="MsoNormal" style="color:red;font-size:48pt">Bootonderhoud</p>');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    // Firefox clears clipboard data supplied through an untrusted event's
    // constructor. Supply the fixture explicitly, as a real paste would.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    const before = { transfer: clipboardData.getData('text/plain'), event: event.clipboardData?.getData('text/plain') };
    element.dispatchEvent(event);
    return { ...before, prevented: event.defaultPrevented, html: element.innerHTML };
  });
  await test.info().attach('paste-evidence.json', { contentType: 'application/json', body: JSON.stringify(pasteEvidence) });
  await expect(input.locator('p')).toHaveText(['Bootonderhoud', 'Tot 30 ton.', 'Contact']);
  await expect(input.locator('[style], .MsoNormal')).toHaveCount(0);
  await input.press('ControlOrMeta+Home');
  await input.press('Shift+End');
  await dialog.getByRole('button', { name:'H2', exact:true }).click();
  await expect(input.locator('h2')).toHaveText('Bootonderhoud');
  await expect(input.locator('p')).toHaveText(['Tot 30 ton.', 'Contact']);
});

test('ordinary typing preserves the caret through spaces, symbols and formatting', async ({ page }) => {
  await fixture(page);
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true });
  await expect(input).toHaveAttribute('contenteditable', 'true');
  await expect(input).toBeEditable();
  await input.fill('');
  await input.pressSequentially('Boot  & water > test');
  await expect.poll(async () => (await input.innerText()).replace(/\u00a0/g, ' ')).toBe('Boot  & water > test');
  await input.press('Home');
  await input.pressSequentially('Onze ');
  await expect.poll(async () => (await input.innerText()).replace(/\u00a0/g, ' ')).toBe('Onze Boot  & water > test');
  await input.press('End');
  await dialog.getByRole('button', { name: 'Vet', exact: true }).click();
  await input.pressSequentially(' veilig');
  await test.info().attach('typing-evidence.json', { contentType: 'application/json', body: JSON.stringify(await input.evaluate(element => ({ html: element.innerHTML, selection: window.getSelection()?.toString(), anchor: window.getSelection()?.anchorOffset, focus: window.getSelection()?.focusOffset }))) });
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
  await expect(input).toHaveAttribute('contenteditable', 'true');
  await expect(input).toBeEditable();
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

test('edited proposals protect facts and placeholders before updating the draft', async ({ page }) => {
  const state = await fixture(page);
  state.blocks['home.werf.p1'] = { page: 'home', values: { 'nl-NL': '<p>Tot 30 ton voor {name}.</p>' } };
  await page.route('**/admin/cms/improve', route => route.fulfill({ json: { text: '<p>Tot 30 ton voor {name}.</p>', warnings: [] } }));
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
  await dialog.getByRole('button', { name: /Maak tekst netjes/ }).click();
  const suggestion = dialog.getByRole('textbox', { name: 'AI-voorstel bewerken', exact: true });
  for (const text of ['Tot 50 ton voor {name}.', 'Tot 30 kg voor {name}.', 'Tot 30 ton.']) {
    await suggestion.fill(text);
    await dialog.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: 'Het bewerkte voorstel' })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true })).toHaveText('Tot 30 ton voor {name}.');
  }
  await suggestion.fill('Capaciteit tot 30 ton voor {name}.');
  await dialog.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
  const input = dialog.getByRole('textbox', { name: 'Tekst bewerken NL', exact: true });
  await expect(input).toHaveText('Capaciteit tot 30 ton voor {name}.');
  await input.press('End');
  await dialog.getByRole('button', { name: 'Regeleinde', exact: true }).click();
  await input.pressSequentially('Welkom');
  await expect(input.locator('br')).toHaveCount(1);
  expect(state.blocks['home.werf.p1'].values['nl-NL']).toBe('<p>Tot 30 ton voor {name}.</p>');
});

for (const [action, label] of [
  ['improve', 'Maak tekst beter'], ['spelling', 'Spelling controleren'],
  ['seo', 'SEO verbeteren'],
  ['shorten', 'Maak korter'], ['lengthen', 'Maak langer'], ['rewrite', 'Herschrijven'],
]) {
  test(`agreed writing action ${action}: original, retry, cancel and explicit apply`, async ({ page }) => {
    const state = await fixture(page);
    state.blocks['home.werf.p1'] = { page: 'home', values: { 'nl-NL': original } };
    let calls = 0;
    await page.route('**/admin/cms/improve', async route => {
      expect(route.request().postDataJSON().action).toBe(action);
      calls++;
      return route.fulfill({ json: { text: proposed, warnings: ['Controleer de bedrijfsfeiten.'] } });
    });
    await page.goto('/nl');
    await page.locator('[data-cms-toggle]').click();
    await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
    const dialog = page.getByRole('dialog');
    const generate = async () => {
      await dialog.getByRole('button', { name: /Verbeter met ChatGPT/ }).click();
      await dialog.getByRole('button', { name: new RegExp(label) }).click();
    };
    await generate();
    const proposal = dialog.getByRole('region', { name: 'AI-voorstel' });
    await expect(proposal.getByRole('heading', { name: 'Origineel' })).toBeVisible();
    await expect(proposal.getByText('Controleer de bedrijfsfeiten.')).toBeVisible();
    await proposal.getByRole('button', { name: '↻ Opnieuw', exact: true }).click();
    await expect.poll(() => calls).toBe(2);
    await proposal.getByRole('button', { name: 'Annuleren', exact: true }).click();
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot kranen');
    await generate();
    await proposal.getByRole('button', { name: '✓ Toepassen', exact: true }).click();
    await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot veilig kranen');
    // Applying changes only the editor; no save or publication has happened.
    expect(state.blocks['home.werf.p1'].values['nl-NL']).toBe(original);
  });
}

test('translations are reviewed before save and existing translations need confirmation', async ({ page }) => {
  const state = await fixture(page);
  state.blocks['home.werf.p1'] = { page: 'home', values: { 'nl-NL': original, 'en-GB': 'Approved English' } };
  let translations = 0, saves = 0;
  await page.route('**/admin/cms/translate', async route => {
    translations++;
    expect(route.request().postDataJSON().text).toBe(original);
    expect(route.request().postDataJSON().target_locales).toEqual(['en-GB', 'de-DE', 'fr-FR']);
    return route.fulfill({ json: { translations: { 'en-GB': proposed, 'de-DE': proposed, 'fr-FR': proposed } } });
  });
  await page.route('**/admin/cms/content-blocks/home.werf.p1', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { key: 'home.werf.p1', cms_revision: null, value_by_locale: state.blocks['home.werf.p1'].values } });
    saves++;
    return route.fulfill({ json: {} });
  });
  await page.goto('/nl');
  await page.locator('[data-cms-toggle]').click();
  await page.locator('[data-cms-block="home.werf.p1"] [data-cms-edit]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Vertalen naar andere talen', { exact: true }).check();
  for (const label of ['EN (bestaand)', 'DE', 'FR']) await dialog.getByRole('checkbox', { name: label, exact: true }).check();
  page.once('dialog', confirmation => confirmation.dismiss());
  await dialog.getByRole('button', { name: 'Vertalen', exact: true }).click();
  expect(translations).toBe(0);
  page.once('dialog', confirmation => confirmation.accept());
  await dialog.getByRole('button', { name: 'Vertalen', exact: true }).click();
  await expect(page.getByText('Vertalingen staan klaar. Controleer de taaltabs voordat u opslaat.', { exact: true })).toBeVisible();
  expect(translations).toBe(1);
  await dialog.getByRole('tab', { name: 'EN', exact: true }).click();
  await expect(dialog.locator('[data-cms-input] h2')).toHaveText('Boot veilig kranen');
  expect(saves).toBe(0);
  expect(state.blocks['home.werf.p1'].values['en-GB']).toBe('Approved English');
});
