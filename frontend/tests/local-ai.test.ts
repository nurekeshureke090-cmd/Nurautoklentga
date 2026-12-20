import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localAnalyze, localIdeas, parseLocalJson } from '../src/lib/local-ai';
import type { ResearchResult } from '../src/types';

const research = {
  niche: '2D Animation', videos: Array.from({length: 10}, (_, i) => ({ videoId:`v${i}`, title:`History of Japan ${i + 1}`, description:'secret description', publishedAt:'2025-01-01', channelId:'c', channelTitle:'channel', viewCount:123, likeCount:0, commentCount:0, duration:'PT5M', thumbnail:'https://example.com/secret-image' })),
  videoTranscripts: [{videoId:'v0',title:'x',language:'en',text:'secret transcript'}],
} as ResearchResult;
const progress = () => {};

test('local analysis is bounded to eight titles, not images or transcripts', async () => {
  let prompt = '';
  const result = await localAnalyze(research, progress, async (p) => { prompt = p; return '{"marketSummary":"History topics","recommendedDirection":"Japan","successfulPatterns":["history"]}'; });
  assert.match(prompt, /History of Japan 8/);
  assert.doesNotMatch(prompt, /History of Japan 9|secret transcript|secret-image|secret description/);
  assert.equal(result.analysis.confidence, 0);
  assert.match(result.metrics.model, /WebLLM/);
});

test('local idea returns unscored shape and bounded source references', async () => {
  const analysis = (await localAnalyze(research, progress, async () => '{"marketSummary":"x","recommendedDirection":"Japan"}')).analysis;
  const result = await localIdeas(research, analysis, progress, async () => '{"title":"Japan in History","hook":"An island nation","summary":"History","inspiredByVideos":[1,9,-1]}');
  assert.equal(result.ideas.length, 1);
  assert.deepEqual(result.ideas[0]?.inspiredByVideos, [1]);
  assert.equal(result.ideas[0]?.estimatedCTR, '—');
  assert.deepEqual(result.topIdeas, []);
});

test('local AI rejects missing content and malformed JSON', async () => {
  assert.throws(() => parseLocalJson('no object'), /to‘liq/);
  assert.throws(() => parseLocalJson('{"broken":'), /to‘liq/);
  await assert.rejects(localAnalyze(research, progress, async () => '{"marketSummary":""}'), /yetarli/);
  await assert.rejects(localAnalyze({...research, videos: []}, progress, async () => '{}'), /video nomlari/);
});

test('cancel stops a pending local model job without dropping the research', async () => {
  const { cancelLocalAI } = await import('../src/lib/local-ai');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  let terminated = false, notifyStart: (() => void) | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  const started = new Promise<void>(resolve => { notifyStart = resolve; });
  class FakeWorker {
    onmessage: unknown;
    constructor() { notifyStart?.(); }
    addEventListener() {}
    postMessage() {}
    terminate() { terminated = true; }
  }
  Object.defineProperty(globalThis, 'window', { configurable:true, value:{} });
  Object.defineProperty(globalThis, 'navigator', { configurable:true, value:{gpu:{}} });
  Object.defineProperty(globalThis, 'Worker', { configurable:true, value:FakeWorker });
  try {
    const task = localAnalyze(research, progress);
    await Promise.race([started, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Worker did not start')), 5000); })]);
    if (timer) clearTimeout(timer);
    cancelLocalAI();
    await assert.rejects(task, /bekor qilindi/);
    assert.equal(terminated, true);
    assert.equal(research.videos?.length, 10);
  } finally {
    if (timer) clearTimeout(timer);
    const restore = (name: string, descriptor: PropertyDescriptor | undefined) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : Reflect.deleteProperty(globalThis, name);
    restore('window', oldWindow); restore('navigator', oldNavigator); restore('Worker', oldWorker);
  }
});
