import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIProviderTimeout, GeminiClient } from '../src/modules/ai/gemini.client.js';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';

test('bounded Gemini timeout stops instead of trying another provider', async () => {
  const originalFetch = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = async () => { fetches++; throw new Error('unexpected fallback'); };
  const client = new GeminiClient({ apiKey: 'fake-key', model: 'test' });
  let signal: AbortSignal | undefined;
  (client as any).genAI = { models: { generateContent: async ({ config }: any) => {
    signal = config.abortSignal;
    throw new DOMException('timeout', 'TimeoutError');
  } } };
  try {
    await assert.rejects(client.generate('system', 'user', { retryRateLimit: false }), AIProviderTimeout);
    assert.ok(signal instanceof AbortSignal);
    assert.equal(fetches, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('bounded Groq timeout does not retry another model or free provider', async () => {
  const originalFetch = globalThis.fetch;
  const keys = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'GEMINI_API_KEYS', 'FREE_TEXT_FALLBACK'];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  process.env.GROQ_API_KEY = 'fake'; delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEYS;
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++; assert.match(String(url), /api\.groq\.com/); assert.ok(options?.signal);
    throw new DOMException('timeout', 'TimeoutError');
  };
  try {
    await assert.rejects(new GeminiClient({ apiKey: '', model: 'test' }).generate('system', 'user', { retryRateLimit: false }), AIProviderTimeout);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    for (const k of keys) if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k];
  }
});

test('analysis returns structured timeout without enabling browser fallback', async () => {
  const original = GeminiClient.prototype.generateJSON;
  const oldGuest = process.env.GUEST_MODE; process.env.GUEST_MODE = 'true';
  let calls = 0;
  GeminiClient.prototype.generateJSON = async () => { calls++; throw new AIProviderTimeout(); };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(r => server.once('listening', r));
  try {
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const jwt = generateAccessToken({ userId: 7, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const research = { niche:'History',language:'en',videoCount:1,averageViews:1,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],videos:[{title:'History',viewCount:1}],generatedAt:'2026-01-01' };
    const res = await fetch(`http://127.0.0.1:${address.port}/ai/analyze`, { method:'POST', headers:{ authorization:`Bearer ${jwt}`, 'content-type':'application/json' }, body:JSON.stringify({research}) });
    assert.equal(res.status, 504); const body = await res.json() as any;
    assert.equal(body.code, 'AI_PROVIDER_TIMEOUT'); assert.match(body.message, /xarajat/); assert.equal(calls, 1);
  } finally {
    GeminiClient.prototype.generateJSON = original;
    if (oldGuest === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = oldGuest;
    await new Promise<void>(r => server.close(() => r()));
  }
});
