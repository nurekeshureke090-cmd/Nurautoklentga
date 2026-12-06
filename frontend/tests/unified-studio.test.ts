import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { listStudioWorks, loadStudioWork, newStudioWork, saveStudioWork, scriptWithMeasuredAudio } from '../src/lib/unified-studio';
import { audioApi } from '../src/lib/api';
import type { Script, VoiceoverResponse } from '../src/types';

const script: Script = { title: 'Story', hook: '', metadata: { totalDuration: '', wordCount: 3, estimatedWordsPerMinute: 145, tone: '', difficulty: 'Easy', productionTips: [] }, structure: [
  { part: 1, type: 'intro', timecode: '', content: 'summary', audio: 'First words', visual: '', tone: '' },
  { part: 2, type: 'end', timecode: '', content: 'summary', audio: 'Last words', visual: '', tone: '' },
] };
const part = (n: number) => ({ part: n, text: n === 1 ? 'First words' : 'Last words', audioUrl: `data:audio/${n}`, audioPath: '', voice: 'v', language: 'en' as const, format: 'mp3', size: 1 });
const voice: VoiceoverResponse = { parts: [{ ...part(1), chunks: 2, audioChunks: ['one', 'two'] }, part(2)], totalParts: 2, totalSize: 2, language: 'en', generatedAt: '' };
const settings = { language: 'en' as const, voice: 'v', rate: 0, volume: 0, pitch: 0 };

test('studio works are separate and preserve partial Flow data and durable start flag across reload', async () => {
  const a = newStudioWork('a', settings, 'style'); a.flowStarted = true; a.media = [{ id: '1-0', base64: 'YWJj', mimeType: 'image/png', isVideo: false }];
  const b = newStudioWork('b', settings, 'style'); b.niche = 'horror';
  await saveStudioWork(a); await saveStudioWork(b);
  assert.equal((await listStudioWorks()).length, 2);
  assert.deepEqual((await loadStudioWork('a'))?.media, a.media);
  assert.equal((await loadStudioWork('a'))?.flowStarted, true);
  assert.equal((await loadStudioWork('b'))?.niche, 'horror');
});

test('shot planning measures all encoded chunks and rejects stale or incomplete narration', async () => {
  const measured = await scriptWithMeasuredAudio(script, voice, x => x, async src => src === 'one' ? 1 : 2);
  assert.deepEqual(measured.structure.map(p => p.durationSeconds), [3, 2]);
  assert.equal(script.structure[0]?.durationSeconds, undefined);
  await assert.rejects(() => scriptWithMeasuredAudio(script, { ...voice, parts: [{ ...part(1), text: 'wrong' }, part(2)] }, x => x, async () => 1), /mos emas/);
  await assert.rejects(() => scriptWithMeasuredAudio(script, { ...voice, parts: [{ ...part(1), chunks: 2 }, part(2)] }, x => x, async () => 1), /bo‘laklari/);
});

test('TTS resumes saved part and waits for durable save before requesting the next part', async () => {
  const original = globalThis.fetch; let calls = 0; let saved = false;
  globalThis.fetch = async (_url, init) => {
    calls++;
    assert.equal(JSON.parse(String(init?.body)).part, 2);
    return Response.json({ success: true, data: part(2) });
  };
  try {
    const result = await audioApi.generateVoiceover(script, settings, undefined, { resumeParts: [part(1)], onPart: async () => { await Promise.resolve(); saved = true; } });
    assert.equal(calls, 1); assert.equal(saved, true); assert.deepEqual(result.parts.map(p => p.part), [1, 2]);
    await assert.rejects(() => audioApi.generateVoiceover(script, settings, undefined, { resumeParts: [part(1)], onPart: async () => { throw new Error('storage failed'); } }), /storage failed/);
  } finally { globalThis.fetch = original; }
});

test('research provider persists for MCP resumes and legacy works retain their original source', async () => {
  const { studioResearchProvider } = await import('../src/lib/unified-studio');
  const work = newStudioWork('provider-mcp', settings, 'style');
  assert.equal(studioResearchProvider(work), null);
  work.research = { source: 'channel' } as any;
  assert.equal(studioResearchProvider(work), 'channel');
  work.researchProvider = 'mcp'; await saveStudioWork(work);
  assert.equal(studioResearchProvider((await loadStudioWork(work.id))!), 'mcp');
});
