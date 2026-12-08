import { test, expect } from '../helpers/browser-test';
import { fixture } from '../helpers/cms-text-fixture';

test('deferred FAQ field loads, formats, saves and preserves a cancelled draft', async ({ page }) => {
  await fixture(page);
  let questions = [{ cat: 'kraan', q: 'Hoe maak ik een afspraak?', a: '<p>Neem contact op.</p>', active: true }];
  let writes = 0;
  await page.route('**/api/v1/admin/settings/faq', async route => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON();
      expect(body.expected_revision).toBe('faq-fixture');
      questions = body.questions; writes++;
    }
    await route.fulfill({ json: { questions_raw: questions, cms_revision: 'faq-fixture' } });
  });
  await page.goto('/nl/faq');
  if (await page.locator('[data-cms-toggle]').getAttribute('aria-pressed') !== 'true') await page.locator('[data-cms-toggle]').click();
  await page.getByRole('button', { name: 'FAQ inhoud bewerken', exact: true }).click();
  let dialog = page.getByRole('dialog');
  let input = dialog.locator('[data-cms-input]').first();
  await expect(input).toHaveAttribute('contenteditable', 'true');
  await input.fill('Een nagekeken antwoord.'); await input.press('ControlOrMeta+A');
  await dialog.getByRole('button', { name: 'Vet', exact: true }).click();
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toHaveCount(0); expect(writes).toBe(1);
  expect(questions[0].a).toContain('<strong>Een nagekeken antwoord.</strong>');
  await page.reload(); if (await page.locator('[data-cms-toggle]').getAttribute('aria-pressed') !== 'true') await page.locator('[data-cms-toggle]').click();
  await page.getByRole('button', { name: 'FAQ inhoud bewerken', exact: true }).click();
  dialog = page.getByRole('dialog'); input = dialog.locator('[data-cms-input]').first();
  await expect(input.locator('strong')).toHaveText('Een nagekeken antwoord.');
  await input.fill('Dit concept wordt geannuleerd.');
  page.once('dialog', confirmation => confirmation.accept());
  await dialog.getByRole('button', { name: 'Sluiten', exact: true }).click();
  await expect(dialog).toHaveCount(0); expect(writes).toBe(1);
  await page.getByRole('button', { name: 'FAQ inhoud bewerken', exact: true }).click();
  await expect(page.getByRole('dialog').locator('[data-cms-input]').first()).toContainText('Een nagekeken antwoord.');
});
