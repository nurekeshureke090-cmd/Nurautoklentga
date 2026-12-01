import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { youtubeApi } from '../src/lib/api';

function makeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

const oldFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = oldFetch;
  for (const key of ['window', 'localStorage', 'sessionStorage']) Reflect.deleteProperty(globalThis, key);
});

test('project analysis uses the browser-connected channel without sending Google token to backend', async () => {
  const local = makeStorage();
  const session = makeStorage();
  local.setItem('nurauto_youtube_connected', '1');
  local.setItem('nurauto_yt_token', JSON.stringify({ accessToken: 'google-secret-token', expiresAt: Date.now() + 3600_000, scope: 'readonly' }));
  Object.assign(globalThis, { localStorage: local, sessionStorage: session, window: { localStorage: local, crypto: webcrypto } });
  let posted = false;
  globalThis.fetch = async (url, options) => {
    const path = String(url);
    if (path.includes('/youtube/v3/channels')) return Response.json({ items: [{ id: 'abc', snippet: { title: 'Vault & Verse' }, statistics: { subscriberCount: '3' } }] });
    if (path.includes('/youtube/v3/search')) return Response.json({ items: [{ id: { videoId: 'v1' } }] });
    if (path.includes('/youtube/v3/videos')) return Response.json({ items: [{ id: 'v1', snippet: { title: 'A video', publishedAt: '2026-01-01' }, statistics: { viewCount: '123' }, contentDetails: { duration: 'PT1M' } }] });
    if (path.endsWith('/youtube/analyze-channel')) {
      posted = true;
      const body = String(options?.body);
      assert.doesNotMatch(body, /google-secret-token/);
      assert.doesNotMatch(JSON.stringify(options?.headers), /google-secret-token/);
      const input = JSON.parse(body).browserChannel;
      assert.equal(input.channelName, 'Vault & Verse');
      assert.equal(input.subscriberCount, 3);
      assert.equal(input.videos[0].viewCount, 123);
      return Response.json({ success: true, data: { channel: { channelName: input.channelName }, analysis: {} } });
    }
    throw new Error(`Unexpected fetch: ${path}`);
  };
  const result = await youtubeApi.analyzeChannel();
  assert.equal(result.channel.channelName, 'Vault & Verse');
  assert.equal(posted, true);
});

test('Google API errors are shown rather than claiming the channel is disconnected', async () => {
  const local = makeStorage();
  local.setItem('nurauto_yt_token', JSON.stringify({ accessToken: 'google-secret-token', expiresAt: Date.now() + 3600_000, scope: 'readonly' }));
  Object.assign(globalThis, { localStorage: local, sessionStorage: makeStorage(), window: { localStorage: local, crypto: webcrypto } });
  globalThis.fetch = async () => Response.json({ error: { message: 'Quota exceeded' } }, { status: 403 });
  await assert.rejects(youtubeApi.analyzeChannel(), /Quota exceeded/);
});
