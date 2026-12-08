import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { writeFileSync } from 'node:fs';
import nl from '../../src/i18n/messages/nl.json';

test.skip(!process.env.PORTAL_VIDEO04, 'Requires the isolated --video04 runner.');

function token(expired = false): string {
  const result = spawnSync('php', ['scripts/video04-portal-fixture.php', expired ? 'expired' : 'valid'], {
    cwd: resolve(process.cwd(), '../krekelbergkassa-backend'), env: process.env, encoding: 'utf8', windowsHide: true,
  });
  expect(result.status, 'Synthetic fixture setup succeeded').toBe(0);
  return JSON.parse(result.stdout).token;
}

test('Magic-link initializes portal immediately, rejects expired/reused links, logs out and logs in again', async ({ page }, info) => {
  const statusCodes: number[] = [];
  const first = token();
  const verify = async (raw: string, valid: boolean) => {
    const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/auth/customer/verify-magic-link'));
    await page.goto('/nl/portal/verify?token=' + encodeURIComponent(raw) + '&returnTo=%2Fnl%2Ffeed');
    const result = await response;
    statusCodes.push(result.status());
    if (valid) {
      expect(result.ok()).toBe(true);
      await expect(page).toHaveURL(/\/nl\/feed$/);
      await expect(page.getByText('Synthetic magic customer', { exact: true }).first()).toBeVisible();
    } else {
      expect(result.ok()).toBe(false);
      await expect(page.getByRole('heading', { name: nl.verify.failed })).toBeVisible();
    }
  };
  await verify(token(true), false);
  await verify(first, true);
  await page.screenshot({ path: info.outputPath('authenticated-without-refresh.png') });
  await page.getByRole('button', { name: nl.adminNew.common.logout, exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const logout = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/portal/logout'), { timeout: 30000 });
  await page.getByRole('dialog').getByRole('button', { name: nl.adminNew.common.logout, exact: true }).click();
  expect((await logout).ok()).toBe(true);
  await expect.poll(async () => (await page.context().cookies()).some(c => c.name === 'krek_portal_session')).toBe(false);
  await verify(first, false);
  await verify(token(), true);
  writeFileSync(join(process.env.PORTAL_LIVE_RUNTIME!, 'magic-link-browser.json'), JSON.stringify({
    status: 'PASS', scope: 'Actual browser and isolated Laravel API; synthetic tokens, no mocked application responses',
    manualRefreshes: 0, statusCodes, logout: true, relogin: true,
  }, null, 2));
});
