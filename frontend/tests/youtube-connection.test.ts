import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getConnectedYouTubeChannel } from '../src/lib/youtube/connection';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of ['window', 'localStorage', 'sessionStorage']) Reflect.deleteProperty(globalThis, key);
});

test('global channel lookup restores the browser OAuth connection', async () => {
  const local = storage();
  local.setItem('nurauto_yt_token', JSON.stringify({ accessToken: 'token', expiresAt: Date.now() + 3600_000, scope: 'readonly' }));
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local } });
  globalThis.fetch = async (url) => {
    assert.match(String(url), /www\.googleapis\.com\/youtube\/v3\/channels/);
    return Response.json({ items: [{ id: 'abc', snippet: { title: 'Vault & Verse' }, statistics: { subscriberCount: '3' } }] });
  };
  const channel = await getConnectedYouTubeChannel();
  assert.equal(channel?.channelName, 'Vault & Verse');
  assert.equal(channel?.channelId, 'abc');
});

test('global lookup respects an explicit disconnect', async () => {
  const local = storage();
  local.setItem('nurauto_youtube_connected', '0');
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local } });
  globalThis.fetch = async () => { throw new Error('Must not fetch'); };
  assert.equal(await getConnectedYouTubeChannel(), null);
});

test('global lookup supports server OAuth when no browser token exists', async () => {
  const local = storage();
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local } });
  globalThis.fetch = async (url) => {
    assert.equal(String(url), '/backend/youtube/channel');
    return Response.json({ success: true, data: { channelId: 'server-id', channelName: 'Server channel' } });
  };
  assert.equal((await getConnectedYouTubeChannel())?.channelName, 'Server channel');
});
