import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrowserScript } from '../src/lib/pollinations-script';
import type { AIAnalysis, ResearchResult, VideoIdea } from '../src/types';

const idea = { title: 'The War That Started Over a Bucket', hook: 'A bucket', summary: 'A story' } as VideoIdea;
const research = { niche: 'Vault & Verse', source: 'channel', videos: [{ title: 'History of Rome' }] } as ResearchResult;
const analysis = { recommendedDirection: 'History' } as AIAnalysis;

test('browser script fallback uses concise narration prompt and no credentials', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://text.pollinations.ai/openai');
    assert.equal(options?.credentials, 'omit');
    assert.equal(options?.referrerPolicy, 'no-referrer');
    const body = JSON.parse(String(options?.body));
    assert.equal(body.max_tokens, 1400);
    assert.match(body.messages[0].content, /History of Rome/);
    assert.match(body.messages[0].content, /not competitors/);
    assert.match(body.messages[0].content, /spoken narration/);
    assert.doesNotMatch(JSON.stringify(options?.headers), /authorization/i);
    return Response.json({ choices: [{ message: { content: '```json\n{"script":{"title":"History","structure":[{"audio":"Narration"}]}}\n```' } }] });
  };
  try { assert.deepEqual(await generateBrowserScript(idea, research, analysis), { title: 'History', structure: [{ audio: 'Narration' }] }); }
  finally { globalThis.fetch = original; }
});

test('browser script reports provider limits and malformed output', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('', { status: 402, headers: { 'Retry-After': '12' } });
    await assert.rejects(generateBrowserScript(idea, research, analysis), /12 soniyadan/);
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: 'invalid' } }] });
    await assert.rejects(generateBrowserScript(idea, research, analysis), /to‘liq ssenariy/);
    globalThis.fetch = async () => { throw new Error('network'); };
    await assert.rejects(generateBrowserScript(idea, research, analysis), /bog‘lanib bo‘lmadi/);
  } finally { globalThis.fetch = original; }
});
