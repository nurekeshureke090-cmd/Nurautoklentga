import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/tts/route';

test('TTS returns separate encoded chunks without changing requested spoken text', async () => {
  const originalFetch = globalThis.fetch;
  const previousVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(new Uint8Array(512).fill(requests), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  };
  try {
    const text = Array(70).fill('narration').join(' ');
    const request = new NextRequest('http://localhost/api/tts', { method: 'POST', body: JSON.stringify({ action: 'part', part: 2, text, voice: 'en-US-GuyNeural', language: 'en' }), headers: { 'content-type': 'application/json' } });
    const result = await POST(request);
    const json = await result.json();
    assert.equal(result.status, 200);
    assert.equal(json.data.text, text);
    assert.equal(json.data.part, 2);
    assert.ok(json.data.chunks > 1);
    assert.equal(json.data.audioChunks.length, json.data.chunks);
    assert.ok(json.data.audioChunks.every((chunk: string) => chunk.startsWith('data:audio/mpeg;base64,')));
  } finally {
    globalThis.fetch = originalFetch;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
  }
});
