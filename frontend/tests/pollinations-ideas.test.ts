import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrowserIdeas } from '../src/lib/pollinations-ideas';
import type { ResearchResult, AIAnalysis } from '../src/types';

const research = { niche: 'Vault & Verse', source: 'channel', videos: [{ title: 'Ancient mysteries', viewCount: 100 }] } as ResearchResult;
const analysis = { successfulPatterns: ['history'], recommendedDirection: 'Ancient history' } as AIAnalysis;

test('browser fallback sends only relevant research to Pollinations and parses ideas', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://text.pollinations.ai/openai');
    assert.equal(options?.credentials, 'omit');
    assert.equal(options?.referrerPolicy, 'no-referrer');
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'openai-fast');
    assert.match(body.messages[0].content, /Ancient mysteries/);
    assert.match(body.messages[0].content, /Niche: 2D Animation/);
    assert.doesNotMatch(body.messages[0].content, /Vault & Verse/);
    assert.match(body.messages[0].content, /Do not claim competitor data/);
    assert.doesNotMatch(JSON.stringify(options?.headers), /authorization/i);
    return Response.json({ choices: [{ message: { content: '```json\n{"ideas":[{"title":"New mystery"}]}\n```' } }] });
  };
  try { assert.deepEqual(await generateBrowserIdeas(research, analysis), [{ title: 'New mystery' }]); }
  finally { globalThis.fetch = original; }
});

test('browser fallback reports rate limit and rejects malformed output', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('', { status: 402, headers: { 'Retry-After': '12' } });
    await assert.rejects(generateBrowserIdeas(research, analysis), /12 soniyadan/);
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: 'not JSON' } }] });
    await assert.rejects(generateBrowserIdeas(research, analysis), /to‘liq/);
    globalThis.fetch = async () => { throw new Error('network'); };
    await assert.rejects(generateBrowserIdeas(research, analysis), /bog‘lanib bo‘lmadi/);
  } finally { globalThis.fetch = original; }
});
