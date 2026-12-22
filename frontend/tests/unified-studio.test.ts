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

/** Fake page + NurAuto extension (v1.14.0) that answers TTS_START like AI Studio would. */
function fakeAiStudio(onJob: (msg: any) => void, version = '1.14.0') {
  const listeners = new Set<(e: any) => void>();
  const win: any = {
    location: { origin: 'https://site.test' },
    addEventListener: (_t: string, f: any) => listeners.add(f),
    removeEventListener: (_t: string, f: any) => listeners.delete(f),
    postMessage: (data: any) => {
      if (data?.source !== 'nurauto' || data.type !== 'TTS_START') return;
      onJob(data);
      const send = (m: any) => setTimeout(() => listeners.forEach((f) => f({ source: win, data: { source: 'nurauto-ext', jobId: data.jobId, ...m } })), 0);
      data.items.forEach((it: any) => send({ type: 'TTS_ITEM', id: it.id, base64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQAAAAA=', mimeType: 'audio/wav' }));
      send({ type: 'TTS_DONE' });
    },
  };
  const doc: any = { querySelector: (sel: string) => (sel.includes('nurauto-flow-extension') ? { getAttribute: () => version } : null) };
  (globalThis as any).window = win; (globalThis as any).document = doc;
  return async () => { await new Promise((r) => setTimeout(r, 20)); delete (globalThis as any).window; delete (globalThis as any).document; };
}

test('voiceover always goes to Google AI Studio in one job, resumes saved parts and waits for durable saves', async () => {
  const jobs: any[] = []; let saved = 0;
  const restore = fakeAiStudio((job) => jobs.push(job));
  const resumed = { ...part(1), engine: 'google-ai-studio' };
  try {
    const result = await audioApi.generateVoiceover(script, settings, undefined, { resumeParts: [resumed], style: 'documentary', onPart: async () => { await Promise.resolve(); saved++; } });
    assert.equal(jobs.length, 1);
    assert.deepEqual(jobs[0].items.map((i: any) => i.text), ['Last words']);
    assert.match(jobs[0].style, /documentary narrator/);
    assert.equal(saved, 1);
    assert.deepEqual(result.parts.map(p => p.part), [1, 2]);
    assert.equal(result.parts[1]?.engine, 'google-ai-studio');
    await assert.rejects(() => audioApi.generateVoiceover(script, settings, undefined, { resumeParts: [resumed], onPart: async () => { throw new Error('storage failed'); } }), /storage failed/);
  } finally { await restore(); }
});

test('voiceover never falls back to another TTS engine when the extension is missing', async () => {
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = (async () => { calls++; return Response.json({}); }) as typeof fetch;
  try {
    await assert.rejects(() => audioApi.generateVoiceover(script, { ...settings, voice: 'en-US-AriaNeural' }), /AI Studio/);
    assert.equal(calls, 0);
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

test('market recommendation creates a separate work and selects its exact id without changing existing media', async () => {
  const { studioWorkFromMarket, resolveStudioWorkId } = await import('../src/lib/unified-studio');
  const previous=newStudioWork('prior-project',settings,'custom'); previous.media=[{id:'old',base64:'YWJj',mimeType:'image/png',isVideo:false}]; await saveStudioWork(previous);
  const research={niche:'Uncover History',videos:[]} as any; const analysis={analysis:{marketSummary:'Sample'}} as any; const idea={title:'Ancient story'} as any;
  const work=studioWorkFromMarket('transferred',settings,'realistic','history',research,analysis,idea,{days:30,publishedAfter:'2026-01-01',publishedBefore:'2026-01-31',channelCount:10,averageChannelViews:123});
  await saveStudioWork(work);
  assert.deepEqual((await loadStudioWork('prior-project'))?.media,previous.media);
  const loaded=await loadStudioWork('transferred'); assert.equal(loaded?.idea?.title,'Ancient story'); assert.equal(loaded?.researchProvider,'mcp-niche'); assert.equal(loaded?.marketEvidence?.channelCount,10);
  const list=await listStudioWorks(); assert.equal(resolveStudioWorkId(list,'transferred'),'transferred'); assert.throws(()=>resolveStudioWorkId(list,'missing'),/topilmadi/);
});


test('new narration work preserves the original and does not reuse old audio or downstream media', async () => {
  const { studioWorkForNewVoice } = await import('../src/lib/unified-studio');
  const old = newStudioWork('old-voice', settings, 'style');
  old.niche = 'vault_verse'; old.script = script; old.audioParts = [part(1)]; old.voiceover = voice;
  old.scriptWikipedia = { query: 'Story', fetchedAt: '2026-01-01', articles: [{ pageId: 1, title: 'Story', url: 'https://en.wikipedia.org/?curid=1', extract: 'Source text' }] };
  old.media = [{ id: 'old-image', base64: 'YWJj', mimeType: 'image/png', isVideo: false }]; old.flowStarted = true;
  await saveStudioWork(old);
  const copy = studioWorkForNewVoice(old, 'clean-voice');
  await saveStudioWork(copy);
  assert.equal(copy.script?.title, 'Story'); assert.equal(copy.niche, 'vault_verse');
  assert.deepEqual(copy.scriptWikipedia, old.scriptWikipedia);
  assert.deepEqual((await loadStudioWork(copy.id))?.scriptWikipedia, old.scriptWikipedia);
  assert.deepEqual(copy.audioParts, []); assert.equal(copy.voiceover, undefined); assert.deepEqual(copy.media, []); assert.equal(copy.flowStarted, false);
  assert.deepEqual((await loadStudioWork(old.id))?.audioParts, [part(1)]);
  assert.equal((await loadStudioWork(old.id))?.flowStarted, true);
});

test('new script work preserves idea and user research without copying any media or approval', async () => {
  const { studioWorkForNewScript } = await import('../src/lib/unified-studio');
  const old = newStudioWork('old-script', settings, 'style');
  old.niche = 'vault_verse'; old.idea = { title: 'Specific incident' } as any;
  old.research = { niche: 'history' } as any; old.analysis = { analysis: {} } as any;
  old.vaultEvidence = 'user notes'; old.vaultSources = 'https://example.org';
  old.script = script; old.voiceReviewSignature = 'reviewed'; old.audioParts = [part(1)]; old.voiceover = voice;
  old.media = [{ id: 'old-image', base64: 'YWJj', mimeType: 'image/png', isVideo: false }];
  await saveStudioWork(old);
  const copy = studioWorkForNewScript(old, 'new-script'); await saveStudioWork(copy);
  assert.equal(copy.idea?.title, 'Specific incident'); assert.equal(copy.vaultEvidence, 'user notes');
  assert.equal(copy.script, undefined); assert.equal(copy.voiceReviewSignature, undefined);
  assert.equal(copy.voiceover, undefined); assert.deepEqual(copy.audioParts, []); assert.deepEqual(copy.media, []);
  assert.deepEqual((await loadStudioWork(old.id))?.audioParts, [part(1)]);
  assert.equal((await loadStudioWork(old.id))?.voiceReviewSignature, 'reviewed');
});

test('review warns on short narration, missing title words and possible AI follow-up without deleting anything', async () => {
  const { scriptReviewWarnings } = await import('../src/lib/unified-studio');
  const work = newStudioWork('review', settings, 'style');
  work.niche = 'vault_verse'; work.durationMinutes = 15; work.idea = { title: 'Nvidia spy incident' } as any;
  const text = 'Generic companies and history. Please provide the date and place for the next five minutes.';
  work.script = { ...script, structure: [{ ...script.structure[0]!, audio: text }] };
  const warnings = scriptReviewWarnings(work);
  assert.ok(warnings.some(w => /qisqa/.test(w)));
  assert.ok(warnings.some(w => /savoli/.test(w)));
  assert.ok(warnings.some(w => /asosiy so‘zlar/.test(w)));
  assert.equal(work.script.structure[0]!.audio, text);
});

test('Bodi maps to itself instead of silently becoming a default voice', async () => {
  const { toAiStudioVoiceId } = await import('../src/lib/api');
  const { geminiVoiceName } = await import('../src/lib/gemini-tts');
  assert.equal(toAiStudioVoiceId('gemini-Bodi'), 'gemini-Bodi');
  assert.equal(geminiVoiceName('gemini-Bodi'), 'Bodi');
});


test('Bodi requires the new extension and sends the exact voice when installed', async () => {
  const jobs: any[] = [];
  let restore = fakeAiStudio(job => jobs.push(job));
  try { await assert.rejects(() => audioApi.generateVoiceover(script, { ...settings, voice: 'gemini-Bodi' }), /v1\.17\.0/); assert.equal(jobs.length, 0); }
  finally { await restore(); }
  restore = fakeAiStudio(job => jobs.push(job), '1.17.0');
  try { await audioApi.generateVoiceover(script, { ...settings, voice: 'gemini-Bodi' }); assert.equal(jobs[0].voice, 'Bodi'); }
  finally { await restore(); }
});

test('source snapshots survive market transfer and a new script without overwriting the original', async () => {
  const { studioWorkFromMarket, studioWorkForNewScript } = await import('../src/lib/unified-studio');
  const news={query:'london fire',fetchedAt:'2026-01-01',ideaTitle:'London Fire: The Story',article:{pageId:44,title:'London Fire',url:'https://en.wikinews.org/?curid=44',extract:'Source text '.repeat(30)}};
  const wiki={query:'london fire',fetchedAt:'2026-01-01',articles:[{pageId:42,title:'London Fire',url:'https://en.wikipedia.org/?curid=42',extract:'Context '.repeat(20)}]};
  const research={niche:'2D Animation',wikinews:news,wikipedia:wiki} as any;
  const analysis={analysis:{}} as any, idea={id:1,title:'London Fire: The Story'} as any;
  const work=studioWorkFromMarket('sourced-work',settings,'style','vault_verse',research,analysis,idea,{days:30,publishedAfter:'2026-01-01',publishedBefore:'2026-01-31',channelCount:3,averageChannelViews:1});
  work.script=script; work.topicSearch={query:'London Fire',videos:[]}; await saveStudioWork(work);
  const copy=studioWorkForNewScript(work,'sourced-copy'); await saveStudioWork(copy);
  assert.deepEqual((await loadStudioWork(copy.id))?.research?.wikinews,news);
  assert.deepEqual((await loadStudioWork(copy.id))?.research?.wikipedia,wiki);
  assert.deepEqual((await loadStudioWork(copy.id))?.topicSearch,work.topicSearch);
  const {sourceMatchesIdea} = await import('../src/lib/sourced-idea');
  assert.equal(sourceMatchesIdea((await loadStudioWork(copy.id))?.research?.wikinews,idea),true);
  assert.equal((await loadStudioWork(work.id))?.script?.title,'Story');
  assert.equal(copy.script,undefined);
});

test('competitor idea provenance survives saving and creating a new script without overwriting old media', async () => {
  const { studioWorkFromMarket, studioWorkForNewScript } = await import('../src/lib/unified-studio');
  const reference={ideaTitle:'Could Nvidia spy on customers?',videoId:'video1',title:'Is Nvidia spying on customers?',channelTitle:'Reference'};
  const research={niche:'2D Animation',competitorIdea:reference} as any;
  const work=studioWorkFromMarket('competitor-work',settings,'style','vault_verse',research,{analysis:{}} as any,{id:1,title:reference.ideaTitle} as any,{days:30,publishedAfter:'2026-01-01',publishedBefore:'2026-01-31',channelCount:3,averageChannelViews:1});
  work.script=script; await saveStudioWork(work);
  const copy=studioWorkForNewScript(work,'competitor-copy'); await saveStudioWork(copy);
  assert.deepEqual((await loadStudioWork(copy.id))?.research?.competitorIdea,reference);
  assert.equal((await loadStudioWork(work.id))?.script?.title,'Story');
  assert.equal(copy.script,undefined);
});
