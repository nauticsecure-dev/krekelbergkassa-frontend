import { test, expect } from '../helpers/browser-test';
import { appendFileSync, mkdirSync } from 'node:fs';

const target = process.env.WERFCANVAS_LOCAL_WEB_URL;
test.skip(!target || !process.env.WERFCANVAS_ACCEPTANCE_BOATS, 'Requires the isolated local acceptance fixture.');

test('local employee acceptance: five yachts, cancellation, completion, storage, history and measured inventory sizes', async ({ page, request }, info) => {
  test.setTimeout(600_000);
  page.setDefaultTimeout(30000);
  await page.setViewportSize({ width: 1680, height: 1000 });
  const boats: { id: string; name: string }[] = JSON.parse(process.env.WERFCANVAS_ACCEPTANCE_BOATS!);
  const token = process.env.WERFCANVAS_RACE_FIRST_TOKEN!;
  const workerToken = process.env.WERFCANVAS_WORKER_TOKEN!;
  const api = process.env.WERFCANVAS_RACE_API_URL! + '/api/v1/admin/yard-canvas';
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
  const chapters: { title: string; elapsedSeconds: number }[] = [];
  mkdirSync(info.outputDir, { recursive: true });
  const began = Date.now();
  const chapter = (title: string) => {
    const entry = { title, elapsedSeconds: (Date.now() - began) / 1000 };
    chapters.push(entry);
    appendFileSync(info.outputPath('chapters.jsonl'), JSON.stringify(entry) + '\n');
  };
  const read = async (id: string) => {
    const response = await request.get(api, { headers, params: { search: id } });
    expect(response.status()).toBe(200);
    return (await response.json()).boats.data.find((boat: { id: string }) => boat.id === id).placement;
  };
  const change = async (id: string, data: object) => {
    const response = await request.patch(api + '/placements/' + id, { headers, data });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  const signIn = async (value: string) => {
    await page.context().clearCookies();
    await page.context().addCookies([{ name: 'krek_session', value: encodeURIComponent(value), url: target! }]);
    await page.goto(target! + '/nl/admin/stalling/werfcanvas', { waitUntil: 'domcontentloaded', timeout: 120000 });
  };
  await signIn(token);
  const map = page.getByLabel('Interactieve werfkaart', { exact: true });
  await expect(map.getByRole('button')).toHaveCount(250, { timeout: 60000 });
  chapter('Populated local yard: 250 synthetic yachts');
  const timings = [];
  for (const count of [25, 50, 100]) {
    await page.getByRole('combobox', { name: 'Zone', exact: true }).selectOption('');
    const start = Date.now();
    await page.getByRole('textbox', { name: 'Zoek boot, klant, registratie of referentie' }).fill('PERF' + count + '-');
    await expect(page.getByRole('region', { name: 'Zoekresultaten' }).locator('li')).toHaveCount(count);
    const searchMs = Date.now() - start;
    await page.getByRole('textbox', { name: 'Zoek boot, klant, registratie of referentie' }).fill('');
    const filterStart = Date.now();
    await page.getByRole('combobox', { name: 'Zone', exact: true }).selectOption('PERF' + count);
    await expect(map.getByRole('button')).toHaveCount(count);
    const filterMs = Date.now() - filterStart;
    const zoom = Date.now();
    await map.focus();
    await map.press('+');
    await map.press('-');
    timings.push({ yachts: count, searchMs, filterToRenderMs: filterMs, twoZoomCommandsMs: Date.now() - zoom });
    expect(filterMs).toBeLessThan(10000);
  }
  await page.getByRole('textbox', { name: 'Zoek boot, klant, registratie of referentie' }).fill('');
  await page.getByRole('combobox', { name: 'Zone', exact: true }).selectOption('');
  await expect(map.getByRole('button')).toHaveCount(250);
  chapter('25, 50 and 100 yacht server-filtered rendering and zoom samples');

  const date = process.env.WERFCANVAS_RACE_DUE_AT!.slice(0, 10);
  const destinations = ['CRANE', 'WASH', 'WORKSHOP', 'STORAGE', 'WATER'];
  const originals = await Promise.all(boats.map(boat => read(boat.id)));
  // API setup and persistence assertions use the same real backend as the UI.
  const cancelled = await change(boats[0].id, { operation: 'plan', version: originals[0].version,
    position: { x: 30, y: 80, rotation: 0, scale: 1, location_code: 'CRANE' }, due_at: date + 'T09:00' });
  expect(cancelled.actual).toEqual(originals[0].actual);
  await page.reload();
  expect((await read(boats[0].id)).actual).toEqual(originals[0].actual);
  await change(boats[0].id, { operation: 'cancel_plan', version: cancelled.version });
  expect((await read(boats[0].id)).actual).toEqual(originals[0].actual);
  chapter('Cancelled proposal leaves actual position unchanged after reload');

  const moves = [];
  for (const [index, boat] of boats.entries()) {
    const current = await read(boat.id);
    const move = await change(boat.id, { operation: 'plan', version: current.version,
      position: { x: 30 + index * 15, y: 80, rotation: index * 15, scale: 1, location_code: destinations[index] },
      due_at: date + 'T' + String(9 + index).padStart(2, '0') + ':00', duration_minutes: 30,
      assigned_to_user_id: process.env.WERFCANVAS_WORKER_ID, instructions: 'Local acceptance: confirm only after physical movement.' });
    expect(move.actual).toEqual(originals[index].actual);
    moves.push(move);
  }
  await page.reload();
  await expect(map.getByRole('button')).toHaveCount(250);
  chapter('Five assigned plans preserve all five actual locations');
  await page.screenshot({ path: info.outputPath('five-planned-yachts.png') });
  await signIn(workerToken);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('navigation', { name: 'Werfweergaven' }).getByRole('button', { name: 'Mijn werk vandaag', exact: true }).click();
  for (const [index, boat] of boats.entries()) {
    const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Verplaatsen: ' + boat.name, exact: true }) });
    for (const label of ['Accepteren', 'Starten', 'Voltooien']) {
      await card.getByRole('button', { name: label, exact: true }).click();
      if (label === 'Voltooien') await card.getByRole('checkbox', { name: 'De boot staat fysiek op deze locatie.' }).check();
      const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && new URL(response.url()).pathname.endsWith('/moves/' + boat.id));
      await card.getByRole('button', { name: 'Bevestigen', exact: true }).click();
      expect((await saved).status()).toBe(200);
      if (label !== 'Voltooien') expect((await read(boat.id)).actual).toEqual(originals[index].actual);
    }
    const completed = await read(boat.id);
    expect(completed.actual.location_code).toBe(destinations[index]);
    expect(completed.previous).toEqual(originals[index].actual);
    expect(completed.planned).toBeNull();
    const replay = await request.patch(api + '/moves/' + boat.id, {
      headers: { Authorization: 'Bearer ' + workerToken, Accept: 'application/json' },
      data: { operation: 'complete', confirmed: true, task_id: moves[index].planned.task_id, version: completed.version - 1 },
    });
    expect(replay.status()).toBe(200);
    expect((await replay.json()).version).toBe(completed.version);
    chapter('Employee confirmed ' + boat.name + ' at ' + destinations[index] + '; completion replay is idempotent');
  }
  await page.screenshot({ path: info.outputPath('employee-mobile-completed.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(token);
  await expect(map.getByRole('button')).toHaveCount(250);
  for (const boat of boats) {
    const history = await request.get(api + '/history', { headers, params: { boat_id: boat.id, event: 'boat.yard.complete' } });
    expect(history.status()).toBe(200);
    expect((await history.json()).events.total).toBe(1);
  }
  const plan = await request.get(api + '/daily-plan', { headers, params: { date } });
  expect(plan.status()).toBe(200);
  const contract = await request.get(process.env.WERFCANVAS_RACE_API_URL! + '/api/v1/stalling/' + process.env.WERFCANVAS_CONTRACT_ID, { headers });
  expect(contract.status(), await contract.text()).toBe(200);
  const storage = await contract.json();
  expect(storage.status).toBe('active');
  expect(storage.location_code).toBe('CRANE');
  chapter('Saved locations, daily plan, one completion audit per yacht and retained active storage verified');
  await signIn(workerToken);
  await page.getByRole('navigation', { name: 'Werfweergaven' }).getByRole('button', { name: 'Dienstenbord', exact: true }).click();
  const board = page.getByRole('region', { name: 'Dienstenbord', exact: true });
  await expect(board).toBeVisible();
  const wash = board.locator('article').filter({ hasText: 'Acceptance washing task' });
  for (const label of ['Bezig', 'Gereed']) {
    const saved = page.waitForResponse(response => response.request().method() === 'PATCH'
      && new URL(response.url()).pathname.includes('/service-board/tasks/'));
    await expect(wash).toHaveAttribute('draggable', 'true');
    await wash.dragTo(board.getByRole('region', { name: label, exact: true }), {
      sourcePosition: { x: 40, y: 20 }, targetPosition: { x: 100, y: 30 },
    });
    expect((await saved).status()).toBe(200);
    await expect(board.getByRole('region', { name: label, exact: true }).locator('article').filter({ hasText: 'Acceptance washing task' })).toBeVisible();
    chapter('Employee dragged the synthetic washing task to ' + label + ' through real Laravel');
  }
  await page.reload();
  await page.getByRole('button', { name: 'Dienstenbord', exact: true }).click();
  await expect(board.getByRole('region', { name: 'Gereed', exact: true }).locator('article').filter({ hasText: 'Acceptance washing task' })).toBeVisible();
  await signIn(token);
  await page.getByRole('button', { name: 'Dienstenbord', exact: true }).click();
  await board.getByRole('button', { name: 'Kolommen beheren', exact: true }).click();
  const name = board.getByRole('textbox', { name: 'Kolomnaam 1', exact: true });
  const original = await name.inputValue();
  await name.fill('QA planning');
  await board.getByRole('button', { name: 'Bord opslaan', exact: true }).click();
  await expect(board.getByRole('region', { name: 'QA planning', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Dienstenbord', exact: true }).click();
  await expect(board.getByRole('region', { name: 'QA planning', exact: true })).toBeVisible();
  await board.getByRole('button', { name: 'Kolommen beheren', exact: true }).click();
  await name.fill(original);
  await board.getByRole('button', { name: 'Bord opslaan', exact: true }).click();
  await expect(board.getByRole('region', { name: original, exact: true })).toBeVisible();
  chapter('Manager renamed a board column, verified persistence after refresh and restored the original setting');
  await page.screenshot({ path: info.outputPath('service-board.png'), fullPage: true });
  await info.attach('acceptance-evidence.json', { contentType: 'application/json', body: JSON.stringify({
    environment: 'isolated local; synthetic yachts; real Laravel API', productionReady: false,
    aiInference: 'BLOCKED: no local NodeODX, runtime, weights or agreed labeled five-photo benchmark', chapters, timings,
    completedYachts: boats.length, realEmployeeUI: true, physicalYardVerification: false,
  }, null, 2) });
});
