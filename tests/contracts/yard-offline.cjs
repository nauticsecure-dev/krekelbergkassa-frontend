// Real Chromium IndexedDB; only transport is stubbed. This is a frontend
// integration regression, not evidence of delivery to the Laravel database.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { chromium } = require('playwright');

test('yard offline queue preserves versions, deduplicates, isolates employees and stops rejected retries', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const source = fs.readFileSync(path.resolve(__dirname, '../../src/lib/offline-sync.ts'), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    await page.route('http://offline.test/**', route => {
      const pathname = new URL(route.request().url()).pathname;
      const body = pathname === '/offline-sync.js' ? compiled : pathname === '/api' ? `
        export async function api(endpoint, options) {
          window.requests.push({ endpoint, ...options });
          if (window.failStatus) throw { status: window.failStatus, message: 'Rejected' };
          return {};
        }` : pathname === '/api-error' ? 'export function getApiErrorMessage(error) { return error.message; }'
        : '<!doctype html><title>Offline regression</title>';
      return route.fulfill({ contentType: pathname === '/' ? 'text/html' : 'text/javascript', body });
    });
    await page.goto('http://offline.test/');
    const result = await page.evaluate(async () => {
      const offline = await import('/offline-sync.js');
      window.requests = [];
      window.failStatus = 0;
      const payload = { task_id: 'task-1', version: 7, operation: 'complete', confirmed: true };
      await offline.queueYardChange('worker-a', '/yard/move-1', payload);
      await offline.queueYardChange('worker-a', '/yard/move-1', payload);
      const duplicateCount = (await offline.listOfflineChanges()).length;
      await offline.syncYardChanges('worker-b');
      const otherWorkerRequests = window.requests.length;
      await Promise.all([offline.syncYardChanges('worker-a'), offline.syncYardChanges('worker-a')]);
      const sent = window.requests.slice();
      const afterSuccess = (await offline.listOfflineChanges()).length;
      const rejected = [];
      for (const status of [409, 403]) {
        await offline.queueYardChange('worker-a', '/yard/move-1', { ...payload, version: status });
        window.failStatus = status;
        await offline.syncYardChanges('worker-a');
        const count = window.requests.length;
        await offline.syncYardChanges('worker-a');
        rejected.push({ status, requests: window.requests.length - count });
      }
      window.failStatus = 0;
      return { duplicateCount, otherWorkerRequests, sent, afterSuccess, rejected,
        failed: (await offline.listOfflineChanges()).map(item => ({ status: item.status, version: item.payload.version })) };
    });
    assert.equal(result.duplicateCount, 1);
    assert.equal(result.otherWorkerRequests, 0);
    assert.equal(result.sent.length, 1);
    assert.equal(result.sent[0].body.version, 7);
    assert.equal(result.sent[0].body.confirmed, true);
    assert.equal(result.afterSuccess, 0);
    assert.deepEqual(result.rejected, [{ status: 409, requests: 0 }, { status: 403, requests: 0 }]);
    assert.deepEqual(result.failed, [{ status: 'failed', version: 403 }, { status: 'failed', version: 409 }]);
  } finally {
    await browser.close();
  }
});
