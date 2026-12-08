import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function worker({ ok = true } = {}) {
  const handlers = {}, deleted = [], writes = [];
  const context = {
    self: { location: { origin: 'https://cms.test' }, addEventListener: (name, fn) => handlers[name] = fn,
      skipWaiting() {}, clients: { claim() {} } }, URL,
    caches: { keys: async () => ['krek-v2', 'krek-v3', 'other-app'], delete: async name => deleted.push(name),
      match: async () => undefined, open: async () => ({ put: async (...args) => writes.push(args), addAll: async () => {} }) },
    fetch: async () => ({ ok, clone: () => ({}) }),
  };
  vm.runInNewContext(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), context);
  return { handlers, deleted, writes };
}
test('upgrade retires previous Krekelberg cache and preserves unrelated caches', async () => {
  const runtime = worker(); let promise;
  runtime.handlers.activate({ waitUntil: value => promise = value }); await promise;
  assert.deepEqual(runtime.deleted, ['krek-v2']);
});
test('Next chunks bypass Cache Storage even when an old cached chunk exists', () => {
  const runtime = worker(); let intercepted = false;
  runtime.handlers.fetch({ request: { method: 'GET', url: 'https://cms.test/_next/static/chunks/app.js' }, respondWith: () => intercepted = true });
  assert.equal(intercepted, false);
});
test('failed icon responses never enter Cache Storage', async () => {
  const runtime = worker({ ok: false }); let promise;
  runtime.handlers.fetch({ request: { method: 'GET', url: 'https://cms.test/icons/icon.png' }, respondWith: value => promise = value });
  await promise;
  assert.equal(runtime.writes.length, 0);
});
