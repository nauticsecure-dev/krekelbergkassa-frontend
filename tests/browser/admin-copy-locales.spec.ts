import { expect, test } from '../helpers/browser-test';

for (const [locale, labels] of Object.entries({
  nl: ['Formulieren & Checklists', 'Nieuw formulier', 'Aanmaken'],
  en: ['Forms & Checklists', 'New form', 'Create'],
  de: ['Formulare und Checklisten', 'Neues Formular', 'Erstellen'],
  fr: ['Formulaires et listes de contrôle', 'Nouveau formulaire', 'Créer'],
})) {
  test(`form controls use ${locale} while content examples keep their declared language`, async ({ page }) => {
    const origin = new URL(test.info().project.use.baseURL!).origin;
    const requests: string[] = [];
    page.on('requestfailed', request => requests.push(`FAILED ${request.url()}: ${request.failure()?.errorText}`));
    await page.context().addCookies([{ name: 'krek_session', value: 'synthetic-copy-review', url: origin }]);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.includes('/api/')) requests.push(url.toString());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith('/api/')) return route.continue();
      if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: {
        id: 'copy-editor', email: 'copy-editor@example.test', name: 'Synthetic Editor', role: 'super_admin', permissions: ['*'],
      } });
      return route.fulfill({ json: { data: [], items: [], meta: { total: 0 } } });
    });
    await page.goto(`/${locale}/admin/forms`);
    try {
      await expect(page.getByRole('heading', { name: labels[0], exact: true })).toBeVisible();
    } catch (error) {
      await test.info().attach('fixture-requests.json', { body: JSON.stringify(requests), contentType: 'application/json' });
      throw error;
    }
    await page.getByRole('button', { name: labels[1], exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByPlaceholder('Winterstalling checklist', { exact: true })).toBeVisible();
    await expect(dialog.getByPlaceholder('Winter storage checklist', { exact: true })).toBeVisible();
    await expect(dialog.getByPlaceholder('Winterlager Checkliste', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: labels[2], exact: true })).toBeVisible();
  });
}
