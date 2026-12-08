import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

test.setTimeout(180_000);

const tags = { nl: 'nl-NL', en: 'en-GB', de: 'de-DE', fr: 'fr-FR' };
const titleKey = 'over-ons.hiswa.title';
const descKey = 'over-ons.hiswa.desc';

async function fixture(page: Page) {
  const origin = new URL(test.info().project.use.baseURL!).origin;
  const store: Record<string, Record<string, string>> = Object.fromEntries(Object.values(tags).map((tag) => [tag, {
    [titleKey]: `Title ${tag}`, [descKey]: `Description ${tag}`,
  }]));
  const writes: Array<{ key: string; body: Record<string, unknown> }> = [];
  let failDescription = false;
  let failRead = false;
  let conflict = false;
  await page.context().addCookies([{ name: 'krek_session', value: 'cms-fixture', url: origin }]);
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: {
      id: 'cms-editor', name: 'Editor', email: 'editor@example.test', role: 'super_admin', permissions: ['cms.manage'],
    } });
    if (url.pathname.endsWith('/cms/page-content')) {
      if (failRead) return route.fulfill({ status: 500, json: { message: 'Read failed' } });
      const values = store[url.searchParams.get('locale') ?? 'nl-NL'] ?? {};
      return route.fulfill({ json: { content_blocks: Object.entries(values).map(([key, value]) => ({ key, value, type: 'short_text' })), media_blocks: [] } });
    }
    if (url.pathname.endsWith('/cms/content-blocks')) {
      if (route.request().method() === 'GET') {
        if (failRead) return route.fulfill({ status: 500, json: { message: 'Read failed' } });
        return route.fulfill({ json: { data: [titleKey, descKey].map((key) => ({
          key, cms_revision: 'revision-1', value_by_locale: Object.fromEntries(Object.entries(store).map(([tag, values]) => [tag, values[key]])),
        })) } });
      }
      const blocks = route.request().postDataJSON().blocks;
      for (const { key, ...body } of blocks) writes.push({ key, body });
      if (conflict) return route.fulfill({ status: 409, json: { message: 'Content changed since this editor opened. Reopen the editor before saving.' } });
      if (failDescription) return route.fulfill({ status: 500, json: { message: 'Save failed' } });
      for (const { key, value_by_locale } of blocks) {
        for (const [tag, value] of Object.entries(value_by_locale)) store[tag][key] = String(value);
      }
      return route.fulfill({ json: { data: [] } });
    }
    return route.fulfill({ json: { data: [], settings: {}, items: [] } });
  });
  return { store, writes, failDescription: () => { failDescription = true; }, recover: () => { failDescription = false; }, failRead: () => { failRead = true; }, conflict: () => { conflict = true; } };
}

for (const [locale, tag] of Object.entries(tags)) {
  test(`HISWA card loads, saves and reloads both fields for ${locale}`, async ({ page }) => {
    const state = await fixture(page);
    const { cms: messages } = JSON.parse(fs.readFileSync(`src/i18n/messages/${locale}.json`, 'utf8'));
    await page.goto(`/${locale}/over-ons`);
    const card = page.locator('[data-cms-card="over-ons.hiswa"]');
    await expect(card).toContainText(`Title ${tag}`);
    await expect(card.locator('button')).toHaveCount(0);
    await page.getByRole('button', { name: messages.enterEdit, exact: true }).click();
    const trigger = card.getByRole('button', { name: messages.editHiswa });
    await expect(trigger).toHaveCSS('opacity', '1');
    const bounds = await trigger.boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
    await trigger.focus();
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog');
    const title = dialog.getByLabel(messages.hiswaTitle, { exact: true });
    const description = dialog.getByLabel(messages.hiswaDescription, { exact: true });
    await expect(title).toHaveValue(`Title ${tag}`);
    await expect(description).toHaveText(`Description ${tag}`);
    await expect(title).toBeFocused();
    // Each tab must load its own content, without leaking drafts into other locales.
    for (const [otherLocale, otherTag] of Object.entries(tags)) {
      await dialog.getByRole('button', { name: otherLocale.toUpperCase(), exact: true }).click();
      await expect(title).toHaveValue(`Title ${otherTag}`);
      await expect(description).toHaveText(`Description ${otherTag}`);
    }
    await dialog.getByRole('button', { name: locale.toUpperCase(), exact: true }).click();
    await title.fill(`Updated title ${tag}`);
    await description.fill(`Updated description ${tag}`);
    await dialog.getByRole('button', { name: messages.publish, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(card).toContainText(`Updated title ${tag}`);
    await expect(card).toContainText(`Updated description ${tag}`);
    expect(state.writes).toEqual([
      { key: titleKey, body: { page: 'over-ons', section: 'story', type: 'short_text', expected_revision: 'revision-1', publication: 'publish', publish_locales: [tag], value_by_locale: { [tag]: `Updated title ${tag}` } } },
      { key: descKey, body: { page: 'over-ons', section: 'story', type: 'paragraph', expected_revision: 'revision-1', publication: 'publish', publish_locales: [tag], value_by_locale: { [tag]: `<p>Updated description ${tag}</p>` } } },
    ]);
    await page.reload();
    await expect(card).toContainText(`Updated title ${tag}`);
    await expect(card).toContainText(`Updated description ${tag}`);
  });
}

test('HISWA editor retains both drafts after a failed atomic save', async ({ page }) => {
  const state = await fixture(page);
  const { cms: messages } = JSON.parse(fs.readFileSync('src/i18n/messages/en.json', 'utf8'));
  await page.goto('/en/over-ons');
  await page.getByRole('button', { name: messages.enterEdit, exact: true }).click();
  await page.getByRole('button', { name: messages.editHiswa }).click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByLabel(messages.hiswaTitle, { exact: true });
  const description = dialog.getByLabel(messages.hiswaDescription, { exact: true });
  await expect(title).toBeEnabled();
  await title.fill('Changed title');
  await description.fill('Changed description');
  state.failDescription();
  await dialog.getByRole('button', { name: messages.publish, exact: true }).click();
  await expect(dialog.getByRole('button', { name: messages.publish, exact: true })).toBeEnabled();
  await expect(description).toHaveText('Changed description');
  expect(state.store['en-GB'][titleKey]).toBe('Title en-GB');
  expect(state.store['en-GB'][descKey]).toBe('Description en-GB');
  state.recover();
  await dialog.getByRole('button', { name: messages.publish, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.writes.map(({ key }) => key)).toEqual([titleKey, descKey, titleKey, descKey]);
});

test('HISWA editor preserves drafts after a revision conflict', async ({ page }) => {
  const state = await fixture(page);
  const { cms: messages } = JSON.parse(fs.readFileSync('src/i18n/messages/en.json', 'utf8'));
  await page.goto('/en/over-ons');
  await page.getByRole('button', { name: messages.enterEdit, exact: true }).click();
  await page.getByRole('button', { name: messages.editHiswa }).click();
  const dialog = page.getByRole('dialog');
  const title = dialog.getByLabel(messages.hiswaTitle, { exact: true });
  await title.fill('My draft');
  state.store['en-GB'][titleKey] = 'Another editor';
  state.conflict();
  await dialog.getByRole('button', { name: messages.publish, exact: true }).click();
  await expect(dialog.getByRole('button', { name: messages.publish, exact: true })).toBeEnabled();
  await expect(title).toHaveValue('My draft');
  expect(state.store['en-GB'][titleKey]).toBe('Another editor');
});

test('HISWA editor blocks writes after a locale load failure', async ({ page }) => {
  const state = await fixture(page);
  const { cms: messages } = JSON.parse(fs.readFileSync('src/i18n/messages/en.json', 'utf8'));
  await page.goto('/en/over-ons');
  await page.getByRole('button', { name: messages.enterEdit, exact: true }).click();
  state.failRead();
  await page.getByRole('button', { name: messages.editHiswa }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByRole('button', { name: messages.publish, exact: true })).toBeDisabled();
  expect(state.writes).toHaveLength(0);
});

test('HISWA edit control stays clickable above the CMS toolbar on a narrow viewport', async ({ page }) => {
  await fixture(page);
  const { cms: messages } = JSON.parse(fs.readFileSync('src/i18n/messages/nl.json', 'utf8'));
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/nl/over-ons');
  await page.getByRole('button', { name: messages.enterEdit, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-cms-toolbar', 'true');
  const trigger = page.locator('[data-cms-card="over-ons.hiswa"]').getByRole('button', { name: messages.editHiswa });
  await trigger.evaluate((node) => node.scrollIntoView({ block: 'end', inline: 'nearest' }));
  const toolbar = page.getByRole('toolbar', { name: messages.toolbarLabel });
  const btnBox = await trigger.boundingBox();
  const barBox = await toolbar.boundingBox();
  expect(btnBox).toBeTruthy();
  expect(barBox).toBeTruthy();
  const overlap = !(
    btnBox!.x + btnBox!.width < barBox!.x ||
    btnBox!.x > barBox!.x + barBox!.width ||
    btnBox!.y + btnBox!.height < barBox!.y ||
    btnBox!.y > barBox!.y + barBox!.height
  );
  expect(overlap).toBe(false);
  await trigger.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
