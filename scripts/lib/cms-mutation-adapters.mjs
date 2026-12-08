import assert from 'node:assert/strict';

// Deployment-owned descriptors adapt UI/network differences, never the proof
// steps or the trusted canonical database probe.
export function mutationAdapter(field, fixture, config) {
  const name = fixture?.mutationAdapter;
  if (!name) return null;
  const adapter = config.mutationAdapters?.[name];
  assert.ok(adapter && typeof adapter === 'object', `Unknown mutation adapter: ${name}`);
  for (const key of ['endpoint', 'input', 'open', 'save', 'loadedRevisionPath', 'savedRevisionPath']) {
    assert.ok(typeof adapter[key] === 'string' && adapter[key].length, `Mutation adapter requires ${key}`);
  }
  const result = { ...adapter };
  for (const key of ['endpoint', 'loadEndpoint', 'saveEndpoint']) {
    if (!result[key]) continue;
    result[key] = result[key].replaceAll('{key}', encodeURIComponent(field.key));
    assert.match(result[key], /^[a-z0-9-]+(?:\/[a-zA-Z0-9_.%:-]+)*$/, `Invalid CMS ${key}`);
    assert.ok(!result[key].split('/').some(part => ['.', '..'].includes(decodeURIComponent(part))), 'Invalid CMS endpoint traversal');
  }
  if (result.shared !== undefined) assert.equal(typeof result.shared, 'boolean');
  return result;
}

export function recordPath(record, path) {
  return path.split('.').reduce((value, key) => value?.[key], record);
}
