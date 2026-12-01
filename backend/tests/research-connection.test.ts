import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { youtubeQueries } from '../src/database/queries.js';

test('research uses the browser token or the authenticated user server account', async () => {
  const originalFetch = globalThis.fetch;
  const oldGet = youtubeQueries.findByUserId.get;
  const oldGuest = process.env.GUEST_MODE;
  process.env.GUEST_MODE = 'true';
  let lookupUser: unknown;
  (youtubeQueries.findByUserId as any).get = (id: number) => { lookupUser = id; return undefined; };
  let googleStatus = 200;
  let googleCalls = 0;
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (!target.startsWith('https://www.googleapis.com/')) return originalFetch(url, options);
    googleCalls++;
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer browser-token');
    if (googleStatus !== 200) return Response.json({ error: { message: 'not authorized' } }, { status: googleStatus });
    if (target.includes('/search?')) return Response.json({ items: [{ id: { videoId: 'v1' }, snippet: { title: 'History story', description: '', publishedAt: '2026-01-01', channelId: 'ch', channelTitle: 'Channel', thumbnails: { medium: { url: '' } } } }] });
    if (target.includes('/videos?')) return Response.json({ items: [{ id: 'v1', statistics: { viewCount: '100', likeCount: '5', commentCount: '1' }, contentDetails: { duration: 'PT1M' } }] });
    return Response.json({ items: [] });
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}/research/analyze`;
    const jwt = generateAccessToken({ userId: 99, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const headers = { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' };
    const request = (extra: Record<string, string> = {}) => fetch(base, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify({ niche: 'history' }) });
    const noToken = await request();
    assert.equal(noToken.status, 400);
    assert.equal(lookupUser, 99);

    const ok = await request({ 'X-YouTube-Access-Token': 'browser-token' });
    assert.equal(ok.status, 200);
    const result = await ok.json() as { data: { videoCount: number; averageViews: number } };
    assert.equal(result.data.videoCount, 1);
    assert.equal(result.data.averageViews, 100);
    assert.ok(googleCalls > 0);

    googleStatus = 401;
    const expired = await request({ 'X-YouTube-Access-Token': 'browser-token' });
    assert.equal(expired.status, 400);
    const error = await expired.text();
    assert.match(error, /muddati tugagan/);
    assert.doesNotMatch(error, /browser-token/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    globalThis.fetch = originalFetch;
    (youtubeQueries.findByUserId as any).get = oldGet;
    if (oldGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = oldGuest;
  }
});
