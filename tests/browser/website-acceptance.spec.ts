import { test, expect } from '../helpers/browser-test';
import { publicPages } from '../../src/lib/seo';

test('French mobile header and footer fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/fr', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main h1')).toBeVisible();
  const overflow = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth, viewport: innerWidth,
    elements: [...document.querySelectorAll('body *')].filter(element => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.right > innerWidth + 1;
    }).slice(0, 15).map(element => ({ tag: element.tagName, class: element.className, text: element.textContent?.slice(0, 100) })),
  }));
  expect(overflow.width, JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.viewport + 1);
});

for (const locale of ['nl', 'en', 'de', 'fr']) {
  test(`real local public pages: ${locale}, rendered SEO, images, links and mobile overflow`, async ({ page }, info) => {
    test.setTimeout(900_000);
    const failures: string[] = [];
    const links = new Set<string>();
    page.on('pageerror', error => failures.push(error.message));
    const titles = new Set<string>();
    for (const path of publicPages) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const response = await page.goto(`/${locale}${path ? '/' + path : ''}`, { waitUntil: 'domcontentloaded' });
      expect.soft(response?.status(), path).toBe(200);
      await expect(page.locator('main h1'), path).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const title = await page.title();
      expect.soft(titles.has(title), `duplicate title ${path}`).toBe(false);
      titles.add(title);
      await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content', /\S/);
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `https://www.krekelberg-nautic.nl/${locale}${path ? '/' + path : ''}`);
      await expect(page.locator('head link[rel="alternate"][hreflang]')).toHaveCount(5);
      // Test deployments must remain excluded even when the CMS says index.
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', /noindex/);
      expect.soft(response?.headers()['x-robots-tag']).toContain('noindex');
      const json = await page.locator('script[type="application/ld+json"]').first().textContent();
      expect(JSON.parse(json!).name).toBe('Krekelberg Nautic');
      await expect(page.locator('[data-cms-toggle]')).toHaveCount(0);
      // Walk down each page to trigger lazy images before checking them.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 800) {
        await page.evaluate(y => window.scrollTo(0, y), y);
        await page.waitForTimeout(75);
      }
      const broken = await page.locator('main img').evaluateAll(images => images.filter(image => image instanceof HTMLImageElement && image.complete && !image.naturalWidth).map(image => image.getAttribute('src')));
      expect.soft(broken, `broken images on ${path}`).toEqual([]);
      const hrefs = await page.locator('a[href]').evaluateAll(elements => elements.map(element => (element as HTMLAnchorElement).getAttribute('href')!));
      hrefs.filter(href => href.startsWith('/') && !href.startsWith('//')).forEach(href => links.add(href));
      for (const width of [390, 768]) {
        await page.setViewportSize({ width, height: 900 });
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} overflow at ${width}`).toBe(true);
      }
      if (['', 'diensten', 'contact'].includes(path)) await page.screenshot({ path: info.outputPath(`${locale}-${path || 'home'}-tablet.png`), fullPage: true });
    }
    await info.attach('public-review.json', { contentType: 'application/json', body: JSON.stringify({ locale, pages: publicPages.length, links: [...links], pageErrors: failures }, null, 2) });
    expect.soft(failures, 'uncaught browser errors').toEqual([]);
  });
}

test('real local navigation, mobile menu, metadata changes and anonymous write protection', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/nl', { waitUntil: 'domcontentloaded' });
  const initialTitle = await page.title();
  await page.getByRole('button', { name: 'Hoofdmenu', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Contact', exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Contact', exact: true }).first().click();
  await expect(page).toHaveURL(/\/nl\/contact$/);
  await expect.poll(() => page.title()).not.toBe(initialTitle);
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://www.krekelberg-nautic.nl/nl/contact');
  for (const [method, path, data] of [
    ['patch', 'content-blocks/home.hero.title', { value_by_locale: { 'nl-NL': 'Unauthorized acceptance probe' } }],
    ['post', 'improve', { text: 'Test', locale: 'nl-NL', action: 'rewrite', rich_text: false }],
    ['patch', 'seo/home', { title_by_locale: { 'nl-NL': 'Unauthorized acceptance probe' } }],
  ] as const) {
    const response = await request[method](`/api/v1/admin/cms/${path}`, { data });
    expect(response.status()).toBe(401);
  }
  expect((await request.get('/robots.txt')).status()).toBe(200);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).not.toContain('<loc>');
});
