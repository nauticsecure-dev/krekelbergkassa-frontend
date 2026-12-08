import assert from 'node:assert/strict';

export function routeRecords(route, fixtures = {}) {
  const configured = fixtures[route];
  if (!configured) return [];
  return (Array.isArray(configured) ? configured : [configured]).map(record => {
    if (typeof record === 'string') record = { url: record };
    let url = record.url ?? route;
    for (const [key, value] of Object.entries(record.params ?? {})) {
      assert.ok(key !== 'locale', 'Locale is selected by the inventory');
      url = url.replaceAll(`[${key}]`, encodeURIComponent(String(value)));
    }
    assert.ok(url.startsWith('/') && !url.startsWith('//') && !url.includes('\\'), 'Record URL must be an on-site path');
    assert.ok(!/\[(?!locale\])/.test(url), `Unresolved route fixture: ${url}`);
    return { fixture_url: url, ...(record.recordId ? { fixture_record_id: record.recordId } : {}) };
  });
}
