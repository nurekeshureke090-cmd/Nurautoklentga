import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSynchronizedTimeline, buildSceneTimeline, frameRange, narrationOf, scriptSignature } from '../src/lib/synchronized-timeline';
import type { Script, VoiceoverResponse, ImageGenerationResponse } from '../src/types';

const script: Script = {
  title: 'Example', hook: '', metadata: { totalDuration: '', wordCount: 2, estimatedWordsPerMinute: 120, tone: '', difficulty: 'Easy', productionTips: [] },
  structure: [
    { part: 1, timecode: '', type: 'intro', content: 'Long description that is not the spoken narration', audio: 'spoken one', visual: 'picture one', tone: '' },
    { part: 2, timecode: '', type: 'outro', content: 'two', audio: 'spoken two', visual: 'picture two', tone: '' },
  ],
};
const voice = (part: number, text: string, url: string) => ({ part, text, audioUrl: url, audioPath: url, voice: 'x', language: 'en', format: 'mp3', size: 1 });
const voiceover: VoiceoverResponse = { parts: [voice(1, 'spoken one', 'a'), voice(2, 'spoken two', 'b')], totalParts: 2, totalSize: 2, language: 'en', generatedAt: '' };
const image: ImageGenerationResponse = {
  orderVerified: true, sourceKind: 'script', scriptSignature: scriptSignature(script), complete: true, totalImages: 3,
  images: [
    { ...script.structure[0]!, imagePrompt: 'first', shots: ['i1', 'i2'] },
    { ...script.structure[1]!, imagePrompt: 'second', shots: ['i3'] },
  ],
};
const resolve = (url: string) => url;
const measure = async (url: string) => ({ a: 10.25, b: 3.5, a1: 2, a2: 8.25 }[url] ?? 0);

test('script narration takes precedence and picture boundaries follow measured audio', async () => {
  assert.equal(narrationOf(script.structure[0]!), 'spoken one');
  const result = await buildSynchronizedTimeline(script, voiceover, image, measure, resolve, resolve);
  assert.equal(result.durationSec, 13.75);
  assert.deepEqual(result.frames.map((f) => [f.src, f.startSec, f.durationSec]), [['i1', 0, 5.125], ['i2', 5.125, 5.125], ['i3', 10.25, 3.5]]);
  assert.deepEqual(result.audio.map((f) => [f.src, f.startSec, f.durationSec]), [['a', 0, 10.25], ['b', 10.25, 3.5]]);
  const a = frameRange(0, 5.125, 30), b = frameRange(5.125, 5.125, 30);
  assert.equal(a.from + a.durationInFrames, b.from);
});

test('separately encoded TTS chunks play in order and define the full part length', async () => {
  const chunks = { ...voiceover, parts: [{ ...voiceover.parts[0]!, chunks: 2, audioChunks: ['a1', 'a2'] }, voiceover.parts[1]!] };
  const result = await buildSynchronizedTimeline(script, chunks, image, measure, resolve, resolve);
  assert.deepEqual(result.audio.map((a) => [a.src, a.startSec]), [['a1', 0], ['a2', 2], ['b', 10.25]]);
  assert.equal(result.frames[2]!.startSec, 10.25);
});

test('reject stale script, missing media, old multi-chunk audio and mismatched speech', async () => {
  await assert.rejects(() => buildSynchronizedTimeline(script, voiceover, { ...image, scriptSignature: 'different' }, measure, resolve, resolve), /bog‘lanmagan/);
  await assert.rejects(() => buildSynchronizedTimeline(script, voiceover, { ...image, complete: false }, measure, resolve, resolve), /olinmagan/);
  await assert.rejects(() => buildSynchronizedTimeline(script, { ...voiceover, parts: [voice(1, 'wrong', 'a')] }, image, measure, resolve, resolve), /mos emas/);
  await assert.rejects(() => buildSynchronizedTimeline(script, { ...voiceover, parts: [{ ...voiceover.parts[0]!, chunks: 2 }, voiceover.parts[1]!] }, image, measure, resolve, resolve), /ko‘p bo‘lakli/);
  await assert.rejects(() => buildSynchronizedTimeline(script, voiceover, { ...image, images: [image.images[0]!] }, measure, resolve, resolve), /yetishmaydi/);
});

test('scene timeline preserves scene order, audio boundaries and checks text', async () => {
  const scenes = [{ num: 1, voiceText: 'spoken one', frames: [{ prompt: 'one' }, { prompt: 'two' }] }, { num: 2, voiceText: 'spoken two', frames: [{ prompt: 'three' }] }];
  const timeline = await buildSceneTimeline(scenes, voiceover, ['i1', 'i2', 'i3'], measure, resolve, resolve);
  assert.equal(timeline.frames[2]!.startSec, 10.25);
  assert.equal(timeline.audio[1]!.startSec, 10.25);
  await assert.rejects(() => buildSceneTimeline(scenes, voiceover, ['i1', null, 'i3'], measure, resolve, resolve), /yetishmayapti/);
  await assert.rejects(() => buildSceneTimeline([{ ...scenes[0]!, voiceText: 'different' }, scenes[1]!], voiceover, ['i1', 'i2', 'i3'], measure, resolve, resolve), /mos emas/);
});

test('word-level sync puts each beat on the heard word; failed recognition keeps word-count timing', async () => {
  const beatImage: ImageGenerationResponse = { ...image, images: [{ ...image.images[0]!, shotNarrations: ['spoken', 'one'] }, image.images[1]!] };
  const heard = async (src: string) => src === 'a' ? [{ text: 'spoken', start: 0.2, end: 0.6 }, { text: 'one', start: 7.5, end: 8 }] : null;
  const synced = await buildSynchronizedTimeline(script, voiceover, beatImage, measure, resolve, resolve, heard);
  assert.deepEqual(synced.frames.map((f) => [f.startSec, f.durationSec]), [[0, 7.5], [7.5, 2.75], [10.25, 3.5]]);
  const fallback = await buildSynchronizedTimeline(script, voiceover, beatImage, measure, resolve, resolve, async () => null);
  assert.deepEqual(fallback.frames.map((f) => [f.startSec, f.durationSec]), [[0, 5.125], [5.125, 5.125], [10.25, 3.5]]);
});
