import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/visual-match/route';
import { aiOrderImages, buildVisualTargets, splitNarration } from '../src/lib/visual-alignment';
import { applyImagePermutation, imageOrderSlots } from '../src/lib/image-order';
import { scriptSignature } from '../src/lib/synchronized-timeline';
import type { ImageGenerationResponse, Script, VoiceoverResponse } from '../src/types';

const script: Script = { title: 'Story', hook: '', metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 0, tone: '', difficulty: 'Easy', productionTips: [] }, structure: [
  { part: 1, type: 'intro', timecode: '', content: 'beginning', audio: 'The king enters the castle. A battle begins near the city.', visual: 'king and battle', tone: '' },
  { part: 2, type: 'end', timecode: '', content: 'end', audio: 'The king wins the battle.', visual: 'victory', tone: '' },
] };
const images: ImageGenerationResponse = { sourceKind: 'script', scriptSignature: scriptSignature(script), complete: true, orderVerified: false, totalImages: 3, images: [
  { ...script.structure[0]!, imagePrompt: 'castle', shots: ['battle', 'castle'], shotPrompts: ['castle', 'battle'] },
  { ...script.structure[1]!, imagePrompt: 'victory', shots: ['victory'] },
] };
const voice: VoiceoverResponse = { parts: script.structure.map((p) => ({ part: p.part, text: p.audio, audioUrl: `audio-${p.part}`, audioPath: '', voice: 'v', language: 'en', format: 'mp3', size: 1 })), totalParts: 2, totalSize: 2, language: 'en', generatedAt: '' };

test('story text is divided in order and requires narration matching the current script', () => {
  const targets = buildVisualTargets(images, script, voice);
  assert.equal(targets.length, 3);
  assert.match(targets[0]!.text, /king enters/);
  assert.match(targets[1]!.text, /battle/);
  assert.equal(targets[2]!.text, 'The king wins the battle.');
  assert.equal(splitNarration('one two', 5).length, 5);
  assert.throws(() => buildVisualTargets({ ...images, scriptSignature: 'wrong' }, script, voice), /bog‘lanishi/);
  assert.throws(() => buildVisualTargets(images, script, { ...voice, parts: [{ ...voice.parts[0]!, text: 'wrong' }, voice.parts[1]!] }), /mos emas/);
});

test('AI sees actual images, assigns by story rather than incoming order, and applies only a valid permutation', async () => {
  const targets = buildVisualTargets(images, script, voice);
  let actionCount = 0;
  const fakeFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)); actionCount++;
    if (body.action === 'describe') {
      assert.deepEqual(body.images.map((i: { data: string }) => i.data), ['thumb-battle', 'thumb-castle', 'thumb-victory']);
      return Response.json({ success: true, images: [{ id: 1, description: 'Battle' }, { id: 2, description: 'Castle' }, { id: 3, description: 'Victory' }] });
    }
    assert.equal(body.targets[0].text, targets[0]!.text);
    return Response.json({ success: true, imageIdsBySlot: [2, 1, 3] });
  };
  const indexes = await aiOrderImages({ sources: ['battle', 'castle', 'victory'], targets, key: 'test-key', signal: new AbortController().signal, thumbnail: async (src) => `thumb-${src}`, request: fakeFetch });
  assert.equal(actionCount, 2);
  const ordered = applyImagePermutation(images, script, indexes);
  assert.deepEqual(imageOrderSlots(ordered, script)?.map((slot) => slot.src), ['castle', 'battle', 'victory']);
  assert.equal(ordered.orderVerified, true);
  assert.equal(ordered.orderMethod, 'ai');
  assert.deepEqual(imageOrderSlots(images, script)?.map((slot) => slot.src), ['battle', 'castle', 'victory']);
  assert.throws(() => applyImagePermutation(images, script, [0, 0, 2]), /to‘liq emas/);
});

test('100 images are processed in batches and saved descriptions can be reused after a failure', async () => {
  const sources = Array.from({ length: 100 }, (_, i) => `image-${i + 1}`);
  const targets = sources.map((_, i) => ({ id: i + 1, text: `story ${i + 1}`, prompt: `prompt ${i + 1}` }));
  const cache = new Map<string, string>(); let descriptions = 0;
  let fail = true;
  const fakeFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    if (body.action === 'describe') { descriptions++; if (descriptions === 3 && fail) return Response.json({ success: false, message: 'failed' }, { status: 500 }); return Response.json({ success: true, images: body.images.map((i: { id: number }) => ({ id: i.id, description: `picture ${i.id}` })).reverse() }); }
    return Response.json({ success: true, imageIdsBySlot: Array.from({ length: 100 }, (_, i) => 100 - i) });
  };
  const options = { sources, targets, key: 'test', signal: new AbortController().signal, thumbnail: async () => 'abc', request: fakeFetch, cache };
  await assert.rejects(() => aiOrderImages(options), /failed/);
  assert.equal(cache.size, 8);
  fail = false; descriptions = 0;
  const result = await aiOrderImages(options);
  assert.equal(descriptions, 23);
  assert.equal(result.length, 100);
  assert.equal(result[0], 99);
  assert.equal(result[99], 0);
});

test('endpoint sends inline image data to Gemini and rejects invalid or duplicate assignments', async () => {
  const original = globalThis.fetch;
  let modelResponse = '{"images":[{"id":1,"description":"a castle"}]}';
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    assert.equal((init?.headers as Record<string, string>)['x-goog-api-key'], 'key');
    const body = JSON.parse(String(init?.body));
    if (body.contents[0].parts.length > 1) assert.equal(body.contents[0].parts[2].inline_data.data, 'YWJj');
    return Response.json({ candidates: [{ content: { parts: [{ text: modelResponse }] } }] });
  };
  const req = (body: unknown) => new NextRequest('http://localhost/api/visual-match', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  try {
    const described = await POST(req({ action: 'describe', key: 'key', images: [{ id: 1, data: 'YWJj' }] }));
    assert.equal(described.status, 200);
    assert.equal((await described.json()).images[0].description, 'a castle');
    const matchBody = { action: 'match', key: 'key', targets: [{ id: 1, text: 'a', prompt: 'a' }, { id: 2, text: 'b', prompt: 'b' }], descriptions: [{ id: 1, description: 'a' }, { id: 2, description: 'b' }] };
    // Takrorli/qisman javob tuzatiladi: ishonchli qismi qoladi, bo'sh joyga qolgan rasm
    modelResponse = '{"imageIdsBySlot":[1,1]}';
    const repaired = await POST(req(matchBody));
    assert.equal(repaired.status, 200);
    assert.deepEqual((await repaired.json()).imageIdsBySlot, [1, 2]);
    modelResponse = '{"imageIdsBySlot":[2]}';
    assert.deepEqual((await (await POST(req(matchBody))).json()).imageIdsBySlot, [2, 1]);
    // Yarmidan kami yaroqli bo'lsa — rad etiladi
    modelResponse = '{"imageIdsBySlot":[7,9]}';
    const result = await POST(req(matchBody));
    assert.equal(result.status, 500);
    assert.match((await result.json()).message, /yaroqli tartib/);
    const missingKey = await POST(req({ action: 'describe', images: [] }));
    assert.equal(missingKey.status, 400);
  } finally { globalThis.fetch = original; }
});

test('invalid model response does not produce a new order', async () => {
  const fakeFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    return body.action === 'describe' ? Response.json({ success: true, images: body.images.map((x: { id: number }) => ({ id: x.id, description: 'picture' })) }) : Response.json({ success: true, imageIdsBySlot: [5, 9] });
  };
  await assert.rejects(() => aiOrderImages({ sources: ['a', 'b'], targets: [{ id: 1, text: 'x', prompt: 'x' }, { id: 2, text: 'y', prompt: 'y' }], key: 'test', signal: new AbortController().signal, thumbnail: async () => 'abc', request: fakeFetch }), /noto‘g‘ri tartib/);
});

test('scene projects use the correct scene voice windows and reorder sceneFrames as well', () => {
  const sceneImage: ImageGenerationResponse = { sourceKind: 'scene', sceneProjectId: 'p', scenePromptList: 'p', totalImages: 3, complete: true, sceneFrames: ['battle', 'castle', 'victory'], images: [{ ...script.structure[0]!, imagePrompt: 'castle', shots: ['battle', 'castle', 'victory'], shotPrompts: ['castle', 'battle', 'victory'] }] };
  const sceneVoice = { ...voice, sceneProjectId: 'p' };
  const scenes = [{ voiceText: script.structure[0]!.audio, frames: [{}, {}] }, { voiceText: script.structure[1]!.audio, frames: [{}] }];
  assert.equal(buildVisualTargets(sceneImage, null, sceneVoice, scenes)[2]!.text, scenes[1]!.voiceText);
  const reordered = applyImagePermutation(sceneImage, null, [1, 0, 2]);
  assert.deepEqual(reordered.sceneFrames, ['castle', 'battle', 'victory']);
  assert.deepEqual(imageOrderSlots(reordered, null)?.map((slot) => slot.src), reordered.sceneFrames);
  assert.throws(() => buildVisualTargets(sceneImage, null, { ...voice, sceneProjectId: 'wrong' }, scenes), /ovozni yarating/);
});

test('cancelled operation does not initiate any request', async () => {
  const controller = new AbortController(); controller.abort();
  let called = false;
  await assert.rejects(() => aiOrderImages({ sources: ['a'], targets: [{ id: 1, text: 'x', prompt: 'x' }], key: 'key', signal: controller.signal, thumbnail: async () => 'abc', request: async () => { called = true; return Response.json({}); } }), { name: 'AbortError' });
  assert.equal(called, false);
});

test('Groq vision endpoint receives image content and limits batches to three', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'qwen/qwen3.8-27b');
    assert.equal(body.messages[0].content[2].image_url.url, 'data:image/jpeg;base64,YWJj');
    return Response.json({ choices: [{ message: { content: JSON.stringify({ images: [{ id: 1, description: 'castle' }] }) } }] });
  };
  const req = (images: unknown[]) => new NextRequest('http://localhost/api/visual-match', { method: 'POST', body: JSON.stringify({ provider: 'groq', action: 'describe', key: 'test', images }) });
  try {
    assert.equal((await POST(req([{ id: 1, data: 'YWJj' }]))).status, 200);
    assert.equal((await POST(req([1,2,3,4].map(id => ({ id, data: 'YWJj' }))))).status, 400);
  } finally { globalThis.fetch = original; }
});
