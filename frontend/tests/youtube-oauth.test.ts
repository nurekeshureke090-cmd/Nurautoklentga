import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import nextConfig from '../next.config';
import { consumeOAuthHash, fetchMyChannel, startGoogleOAuth } from '../src/lib/youtube/oauth';

function storage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, 'window');
  Reflect.deleteProperty(globalThis, 'sessionStorage');
});

test('CSP permits browser YouTube requests and thumbnails', async () => {
  const headers = await nextConfig.headers!();
  const csp = headers.flatMap((entry) => entry.headers).find((header) => header.key === 'Content-Security-Policy')!.value;
  const connect = csp.split('; ').find((part) => part.startsWith('connect-src '))!;
  const img = csp.split('; ').find((part) => part.startsWith('img-src '))!;
  assert.match(connect, /https:\/\/www\.googleapis\.com/);
  assert.match(img, /https:\/\/\*\.ytimg\.com/);
});

test('browser OAuth validates state and can read channel data', async () => {
  const local = storage();
  const session = storage();
  const location = { origin: 'https://example.test', pathname: '/dashboard/youtube', search: '', hash: '', href: '' };
  Object.assign(globalThis, {
    sessionStorage: session,
    window: { location, localStorage: local, crypto: webcrypto, history: { replaceState() {} } },
  });
  assert.equal(startGoogleOAuth('client-id'), true);
  const state = new URL(location.href).searchParams.get('state');
  assert.ok(state);
  location.hash = `#access_token=valid-token&expires_in=3600&state=${state}`;
  assert.deepEqual(consumeOAuthHash(), { connected: true, error: null });
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /^https:\/\/www\.googleapis\.com\/youtube\/v3\/channels\?/);
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer valid-token');
    return new Response(JSON.stringify({ items: [{ id: 'channel-id', snippet: { title: 'My channel' }, statistics: {} }] }));
  };
  assert.equal((await fetchMyChannel('valid-token')).channelName, 'My channel');
});

test('browser OAuth rejects an unverified state', () => {
  const local = storage();
  const session = storage();
  const location = { origin: 'https://example.test', pathname: '/dashboard/youtube', search: '', hash: '', href: '' };
  Object.assign(globalThis, {
    sessionStorage: session,
    window: { location, localStorage: local, crypto: webcrypto, history: { replaceState() {} } },
  });
  startGoogleOAuth('client-id');
  location.hash = '#access_token=unexpected&state=wrong';
  assert.equal(consumeOAuthHash().connected, false);
  assert.equal(local.getItem('nurauto_yt_token'), null);
});

test('a network error gives an actionable message', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(fetchMyChannel('token'), /YouTube serveriga ulanib bo‘lmadi/);
});
