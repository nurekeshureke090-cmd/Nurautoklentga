import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient, pollinationsText } from '../src/modules/ai/gemini.client.js';

const research = { niche: 'Horror Stories', language: 'en', videoCount: 1, averageViews: 120, videos: [{ title: 'The hidden truth', viewCount: 120 }], competitors: [] };
const analysis = { marketSummary: 'summary', successfulPatterns: 'storytelling', contentGaps: null, audienceProfile: 42 };

test('ideas endpoint handles imperfect AI data, reuses research, and reports provider failures accurately', async () => {
  const original = GeminiClient.prototype.generateJSON;
  const oldGuest = process.env.GUEST_MODE;
  process.env.GUEST_MODE = 'true';
  let calls = 0;
  let mode = 'success';
  let captured = '';
  GeminiClient.prototype.generateJSON = async <T>(_system: string, prompt: string, options?: any): Promise<T> => {
    calls++;
    captured = prompt;
    assert.equal(options.retryRateLimit, false);
    if (mode === 'quota') throw new Error('Bepul matn xizmati 402: provider limit');
    if (mode === 'auth') throw new Error('provider API key invalid');
    if (mode === 'json' && calls === 1) throw new Error('Failed to parse Gemini response as JSON');
    if (mode === 'empty') return { ideas: [] } as T;
    return { ideas: [{ title: 'A new idea', estimatedCTR: 5, estimatedRetention: null, inspiredByVideos: [1] }] } as T;
  };
  const jwt = generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' });
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/video-ideas/generate`;
    const post = (body: unknown) => fetch(url, { method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let response = await post({ research, analysis });
    assert.equal(response.status, 200, await response.clone().text());
    const result = await response.json() as { data: { ideas: Array<{ title: string; estimatedCTR: string }>; topIdeas: unknown[] } };
    assert.equal(result.data.ideas[0]?.title, 'A new idea');
    assert.equal(result.data.ideas[0]?.estimatedCTR, '—');
    assert.equal(result.data.topIdeas.length, 1);
    assert.match(captured, /storytelling/);
    assert.match(captured, /The hidden truth/);

    calls = 0; mode = 'quota';
    response = await post({ research, analysis });
    assert.equal(response.status, 429);
    const quota = await response.json() as { code: string; message: string };
    assert.match(quota.message, /limiti/);
    assert.equal(quota.code, 'POLLINATIONS_UNAVAILABLE');
    assert.equal(calls, 1, 'do not retry a rate limit');

    response = await fetch(`http://127.0.0.1:${address.port}/video-ideas/score`, {
      method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
      body: JSON.stringify({ research, analysis, ideas: [{ title: 'Browser idea', inspiredByVideos: [1] }] }),
    });
    assert.equal(response.status, 200);
    const scored = await response.json() as { data: { topIdeas: Array<{ title: string }> } };
    assert.equal(scored.data.topIdeas[0].title, 'Browser idea');

    calls = 0; mode = 'auth';
    response = await post({ research, analysis });
    assert.equal(response.status, 503, 'provider error must not log the user out');
    assert.equal(calls, 1);

    calls = 0; mode = 'json';
    response = await post({ research, analysis });
    assert.equal(response.status, 502);
    assert.equal(calls, 1, 'do not silently generate again for malformed JSON');

    calls = 0; mode = 'empty';
    response = await post({ research, analysis });
    assert.equal(response.status, 502);
    response = await post({ research: { ...research, videos: [] }, analysis });
    assert.equal(response.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    GeminiClient.prototype.generateJSON = original;
    if (oldGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = oldGuest;
  }
});

test('rate-limited free provider does not wait and repeat when retries are disabled', async () => {
  const original = globalThis.fetch;
  const oldFallback = process.env.FREE_TEXT_FALLBACK;
  delete process.env.FREE_TEXT_FALLBACK;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('retry after 45 s', { status: 402 }); };
  try {
    await assert.rejects(pollinationsText('system', 'user', { retryRateLimit: false }), /402/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
    if (oldFallback === undefined) delete process.env.FREE_TEXT_FALLBACK; else process.env.FREE_TEXT_FALLBACK = oldFallback;
  }
});

test('idea prompt gives the AI views/day, outlier ratio and monetization rules', async () => {
  const { VideoIdeaPromptBuilder, viewsPerDay, outlierLabel } = await import('../src/modules/video-ideas/prompts/video-idea.prompt.js');
  const now = Date.parse('2026-12-13T00:00:00Z');
  assert.equal(viewsPerDay(10_000, '2026-12-03T00:00:00Z', now), 1000);
  assert.equal(viewsPerDay(500, 'not a date', now), 0);
  assert.equal(outlierLabel({ viewCount: 420_000, channelId: 'c1' }, { competitors: [{ channelId: 'c1', averageViews: 100_000 } as never] }), '4.2x its channel average');
  assert.equal(outlierLabel({ viewCount: 1, channelId: 'x' }, { competitors: [] }), 'channel average unknown');
  const system = new VideoIdeaPromptBuilder().buildSystemPrompt();
  assert.match(system, /OUTLIER/);
  assert.match(system, /mid-roll/);
  assert.match(system, /Advertiser-friendly/);
});
