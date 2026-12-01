import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { researchApi } from '../src/lib/api';
function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of ['window', 'localStorage', 'sessionStorage']) Reflect.deleteProperty(globalThis, key);
});
test('research sends the browser token only to the same-origin backend', async () => {
  const local = storage();
  local.setItem('nurauto_yt_token', JSON.stringify({ accessToken: 'browser-token', expiresAt: Date.now() + 3600_000, scope: 'readonly' }));
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local, crypto: webcrypto, location: { origin: 'https://example.test' } } });
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), '/backend/research/analyze');
    assert.equal((options?.headers as Record<string, string>)['X-YouTube-Access-Token'], 'browser-token');
    assert.doesNotMatch(String(options?.body), /browser-token/);
    return Response.json({ success: true, data: { niche: 'history' } });
  };
  assert.equal((await researchApi.analyzeNiche('history')).niche, 'history');
});
