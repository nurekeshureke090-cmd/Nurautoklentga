import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { GeminiClient } from '../src/modules/ai/gemini.client.js';

test('AI receives channel-only evidence and is told not to invent competitor findings', async () => {
  const previous = process.env.GUEST_MODE;
  process.env.GUEST_MODE = 'true';
  const oldGenerate = GeminiClient.prototype.generateJSON;
  let prompt = '';
  GeminiClient.prototype.generateJSON = async <T>(_system: string, user: string): Promise<T> => {
    prompt = user;
    return { marketSummary: 'Tarixiy hikoyalar', successfulPatterns: [], avoidPatterns: [], contentGaps: [], recommendedDirection: 'Tarix', audienceProfile: '', confidence: 0.5 } as T;
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const jwt = generateAccessToken({ userId: 7, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const research = { niche: 'Kanalimdagi nisha — Vault & Verse', source: 'channel', channelName: 'Vault & Verse', channelId: 'UC1', language: 'auto', videoCount: 1, averageViews: 12, averageLikes: 1, averageComments: 0, keywords: [{ keyword: 'history', count: 1, percentage: 100 }], titlePatterns: [], competitors: [], videos: [{ videoId: 'v1', title: 'Ancient History', viewCount: 12 }], generatedAt: new Date().toISOString() };
    const res = await fetch(`http://127.0.0.1:${address.port}/ai/analyze`, { method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: JSON.stringify({ research }) });
    assert.equal(res.status, 200, await res.clone().text());
    assert.match(prompt, /only recent public videos/);
    assert.match(prompt, /Vault & Verse/);
    assert.match(prompt, /Do not claim to have analyzed competitors/);
    assert.match(prompt, /Ancient History/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    GeminiClient.prototype.generateJSON = oldGenerate;
    if (previous === undefined) delete process.env.GUEST_MODE; else process.env.GUEST_MODE = previous;
  }
});
