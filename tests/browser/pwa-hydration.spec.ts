import { test, expect } from '../helpers/browser-test';
import nl from '../../src/i18n/messages/nl.json';

test('an install prompt captured before hydration preserves matching server markup', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const add = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      add(type, listener, options);
      if (type === 'beforeinstallprompt' && typeof listener === 'function') {
        const event = new Event(type, { cancelable: true });
        Object.assign(event, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed', platform: 'web' }) });
        listener.call(window, event);
      }
    }) as typeof window.addEventListener;
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/nl', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('header').getByRole('button', { name: nl.install.trigger, exact: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
