import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Vercel (SQLite yo'q) rejimi: YouTube ulanishi shifrlangan cookie'da saqlanishi kerak.
 * Testni SQLite topilmaydigan ishchi papkadan ishga tushiring (masalan `cd /tmp`),
 * aks holda u o'tkazib yuboriladi.
 */
test('YouTube connection persists without a database (encrypted cookie)', async (t) => {
  process.env.GUEST_MODE = 'true';
  process.env.SECRET_KEY = 'test-secret-key-for-cookie-store-0123456789';
  process.env.JWT_SECRET = 'j'.repeat(40);
  process.env.FRONTEND_URL = 'https://example.test';
  process.env.GOOGLE_CLIENT_ID = 'test-client';
  process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

  const { isDatabaseAvailable } = await import('../src/database/resilient.js');
  if (isDatabaseAvailable()) {
    t.skip('SQLite mavjud — bu test bazasiz rejim uchun');
    return;
  }

  const { YouTubeOAuth } = await import('../src/modules/youtube/youtube.oauth.js');
  const { YouTubeController } = await import('../src/modules/youtube/youtube.controller.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  (YouTubeOAuth.prototype as any).getTokens = async () => ({
    access_token: 'ya29.fake', refresh_token: '1//fake-refresh', expires_in: 3600, token_type: 'Bearer', scope: '',
  });
  (YouTubeController.prototype as any).getChannelInfo = async () => ({
    id: 'UC123', name: 'Mening kanalim', handle: 'mening', thumbnail: null, subscriberCount: 42,
  });

  const { createApp } = await import('../src/app.js');
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const url = `http://127.0.0.1:${addr.port}`;
  const auth = { Authorization: `Bearer ${generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' })}` };

  try {
    const before = await fetch(`${url}/youtube/channel`, { headers: auth });
    assert.equal(before.status, 404);

    const state = new YouTubeOAuth().generateState(1);
    const cb = await fetch(`${url}/youtube/callback?code=abc&state=${encodeURIComponent(state)}`, { redirect: 'manual' });
    assert.equal(cb.status, 302);
    assert.equal(cb.headers.get('location'), 'https://example.test/dashboard/youtube?youtube=connected');
    const setCookie = cb.headers.get('set-cookie') ?? '';
    assert.match(setCookie, /nurauto_yt_account=v1%3A/);
    assert.match(setCookie, /HttpOnly/i);
    assert.doesNotMatch(setCookie, /fake-refresh/);
    const cookie = setCookie.split(';')[0]!;

    const after = await fetch(`${url}/youtube/channel`, { headers: { ...auth, cookie } });
    assert.equal(after.status, 200);
    const body = await after.json() as { data: { channelName: string; channelId: string } };
    assert.equal(body.data.channelName, 'Mening kanalim');
    assert.equal(body.data.channelId, 'UC123');

    // Boshqa modullar (Tadqiqot) ham shu ulanishni ko'radi
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) => {
      const u = String(input instanceof Request ? input.url : input);
      if (u.includes('googleapis.com')) return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
      return realFetch(input, init);
    }) as typeof fetch;
    try {
      const niches = await (await fetch(`${url}/research/niches`, { headers: auth })).json() as { data: Array<{ id: string }> };
      const research = await fetch(`${url}/research/analyze`, {
        method: 'POST',
        headers: { ...auth, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ niche: niches.data[0]!.id }),
      });
      const researchBody = await research.json() as { code?: string };
      assert.notEqual(researchBody.code, 'YOUTUBE_NOT_CONNECTED');
      const noCookie = await fetch(`${url}/research/analyze`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ niche: niches.data[0]!.id }),
      });
      assert.equal(((await noCookie.json()) as { code?: string }).code, 'YOUTUBE_NOT_CONNECTED');
    } finally {
      globalThis.fetch = realFetch;
    }

    // Boshqa foydalanuvchi bu cookie'dan foydalana olmaydi
    const other = { Authorization: `Bearer ${generateAccessToken({ userId: 2, email: 'x@example.test', googleId: 'guest-user' })}` };
    const foreign = await fetch(`${url}/youtube/channel`, { headers: { ...other, cookie } });
    assert.equal(foreign.status, 404);

    const off = await fetch(`${url}/youtube/disconnect`, { method: 'POST', headers: { ...auth, cookie } });
    assert.equal(off.status, 200);
    assert.match(off.headers.get('set-cookie') ?? '', /nurauto_yt_account=;/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
