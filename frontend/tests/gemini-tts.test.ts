import test from 'node:test';
import assert from 'node:assert/strict';
import { concatWav, geminiSpeak, geminiVoiceName, isWav, pcmOf, splitForGemini, wavDurationSec, wavFromPcm } from '../src/lib/gemini-tts';

const pcm = (samples: number) => new Uint8Array(samples * 2).fill(1);

test('WAV helpers: header, PCM extraction, merge and duration', () => {
  const a = wavFromPcm(pcm(24000));
  assert.ok(isWav(a));
  assert.equal(pcmOf(a).length, 48000);
  assert.equal(wavDurationSec(a), 1);
  const merged = concatWav([a, pcm(12000)]);
  assert.equal(wavDurationSec(merged), 1.5);
});

test('voice mapping keeps gemini voices and maps edge voices by gender', () => {
  assert.equal(geminiVoiceName('gemini-Puck'), 'Puck');
  assert.equal(geminiVoiceName('en-US-AriaNeural'), 'Sulafat');
  assert.equal(geminiVoiceName('en-US-GuyNeural'), 'Charon');
  assert.equal(geminiVoiceName('uz-UZ-SardorNeural'), 'Charon');
});

test('long text is split on sentences under the limit', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
  const parts = splitForGemini(text, 200);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 200));
  assert.equal(parts.join(' '), text);
});

test('uses the Interactions API first, then falls back to generateContent PCM; rotates keys on quota', async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; key: string; body: any }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const key = (init.headers as Record<string, string>)['x-goog-api-key']!;
    const body = JSON.parse(String(init.body));
    calls.push({ url, key, body });
    if (key.startsWith('AAAA')) return new Response('quota', { status: 429 });
    if (url.endsWith('/interactions')) return new Response('nope', { status: 404 });
    const data = Buffer.from(pcm(4800)).toString('base64');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data } }] } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const r = await geminiSpeak('Hello there, gamer.', { key: `AAAA${'x'.repeat(30)}, BBBB${'y'.repeat(30)}`, voice: 'Puck', style: 'gamer' });
    assert.equal(r.model, 'gemini-3.1-flash-tts-preview');
    assert.ok(isWav(r.merged));
    assert.equal(wavDurationSec(r.merged), 0.2);
    const first = calls[0]!;
    assert.ok(first.url.endsWith('/interactions'));
    assert.equal(first.body.model, 'gemini-3.8-flash-tts');
    assert.equal(first.body.generation_config.speech_config[0].voice, 'Puck');
    assert.match(first.body.input[0].content[0].annotations[0].style, /Roblox/);
    assert.equal(first.body.input[0].content[0].text, 'Hello there, gamer.');
    const generate = calls.find((c) => c.url.includes(':generateContent'))!;
    assert.equal(generate.body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck');
    assert.ok(calls.some((c) => c.key.startsWith('BBBB')));
  } finally {
    globalThis.fetch = original;
  }
});

test('Interactions API WAV answer is used as is', async () => {
  const original = globalThis.fetch;
  const wav = wavFromPcm(pcm(2400));
  globalThis.fetch = (async () => new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: Buffer.from(wav).toString('base64') }] }] }), { status: 200 })) as unknown as typeof fetch;
  try {
    const r = await geminiSpeak('Hi.', { key: 'k'.repeat(39), voice: 'Charon' });
    assert.equal(r.model, 'gemini-3.8-flash-tts');
    assert.deepEqual(Array.from(r.merged), Array.from(wav));
  } finally {
    globalThis.fetch = original;
  }
});
