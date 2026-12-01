import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { buildChannelResearch, getChannelResearch } from '../src/lib/youtube/channel-research';
import { researchMatchesNiche } from '../src/lib/research-niche';
import type { YouTubeVideo } from '../src/types';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
}
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of ['window', 'localStorage', 'sessionStorage']) Reflect.deleteProperty(globalThis, key);
});
const video: YouTubeVideo = { id: 'v1', title: 'Ancient History Secrets', description: '', thumbnail: '', publishedAt: '2026-01-01', viewCount: 120, likeCount: 8, commentCount: 2, duration: 'PT1M' };

test('channel research is built from its actual videos and is reusable by the next steps', () => {
  const result = buildChannelResearch({ channelId: 'UC1', channelName: 'Vault & Verse' }, [video, { ...video, id: 'v2', title: 'Ancient History Mystery', viewCount: 80 }]);
  assert.equal(result.videoCount, 2);
  assert.equal(result.averageViews, 100);
  assert.equal(result.channelName, 'Vault & Verse');
  assert.equal(result.keywords.find(k => k.keyword === 'ancient')?.count, 2);
  assert.deepEqual(result.competitors, []);
  assert.equal(result.videos?.[0]?.videoId, 'v1');
  assert.equal(researchMatchesNiche(result, 'my_channel'), true);
  assert.throws(() => buildChannelResearch({ channelId: 'UC1', channelName: 'Empty' }, []), /ochiq videolar topilmadi/);
});

test('browser OAuth retrieves the connected channel and its videos without exposing the token to the backend', async () => {
  const local = storage();
  local.setItem('nurauto_yt_token', JSON.stringify({ accessToken: 'google-secret', expiresAt: Date.now() + 3600000, scope: 'readonly' }));
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local, crypto: webcrypto } });
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /^https:\/\/www\.googleapis\.com\/youtube\/v3\//);
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer google-secret');
    if (String(url).includes('/channels?')) return Response.json({ items: [{ id: 'UC1', snippet: { title: 'Vault & Verse' }, statistics: {} }] });
    if (String(url).includes('/search?')) return Response.json({ items: [{ id: { videoId: 'v1' } }] });
    return Response.json({ items: [{ id: 'v1', snippet: { title: video.title, publishedAt: video.publishedAt }, statistics: { viewCount: '120' }, contentDetails: {} }] });
  };
  const result = await getChannelResearch();
  assert.equal(result.channelName, 'Vault & Verse');
  assert.equal(result.videos?.[0]?.title, video.title);
});

test('server OAuth fallback uses the connected account and empty channels are not reported as analyzed', async () => {
  const local = storage();
  Object.assign(globalThis, { localStorage: local, sessionStorage: storage(), window: { localStorage: local, crypto: webcrypto } });
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/youtube/channel')) return Response.json({ success: true, data: { channelId: 'UC1', channelName: 'Server channel' } });
    if (String(url).includes('/youtube/videos?')) return Response.json({ success: true, data: [video] });
    throw new Error(`Unexpected ${url}`);
  };
  assert.equal((await getChannelResearch()).channelName, 'Server channel');
  local.setItem('nurauto_youtube_connected', '0');
  await assert.rejects(getChannelResearch(), /kanalingizni ulang/);
});
