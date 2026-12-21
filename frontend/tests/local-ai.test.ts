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

test('WebLLM worker string errors remain diagnosable without exposing credentials or URLs', async () => {
  const { localAIError } = await import('../src/lib/local-ai');
  assert.match(localAIError('Error: WebGPU device lost').message, /WebGPU device lost/);
  assert.match(localAIError(new Error('Lokal AI bekor qilindi.')).message, /bekor qilindi/);
  const message = localAIError('Error: fetch https://example.org/model?token=hidden Bearer abc123 sk-test-secret-value AIza1234fakekey').message;
  assert.doesNotMatch(message, /example\.org|token=hidden|abc123|sk-test-secret-value|AIza1234fakekey/);
  assert.match(localAIError(undefined).message, /sababi olinmadi/);
});

test('worker generation string rejection reaches the UI as a meaningful Error', async () => {
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  let terminated = false;
  class FakeWorker {
    onmessage?: (message: unknown) => void;
    addEventListener() {}
    postMessage(message: {kind: string; uuid: string}) {
      queueMicrotask(() => this.onmessage?.({kind: message.kind === 'reload' ? 'return' : 'throw', uuid: message.uuid, content: message.kind === 'reload' ? null : 'Error: WebGPU device lost'}));
    }
    terminate() { terminated = true; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {gpu: {}} });
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  try {
    await assert.rejects(localAnalyze(research, progress), (error: unknown) => error instanceof Error && /WebGPU device lost/.test(error.message));
    assert.equal(terminated, true);
  } finally {
    const restore = (name: string, descriptor: PropertyDescriptor | undefined) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : Reflect.deleteProperty(globalThis, name);
    restore('window', oldWindow); restore('navigator', oldNavigator); restore('Worker', oldWorker);
  }
});

test('WebLLM streams analysis and ideas with the appropriate JSON schema', async () => {
  const { LOCAL_ANALYSIS_SCHEMA, LOCAL_IDEA_SCHEMA, cancelLocalAI } = await import('../src/lib/local-ai');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  const schemas: string[] = [];
  let output = '', cursor = 0;
  class FakeWorker {
    onmessage?: (message: unknown) => void;
    addEventListener() {}
    postMessage(message: {kind: string; uuid: string; content?: {request?: {response_format?: {type?: string; schema?: string}}}}) {
      let content: unknown = null;
      if (message.kind === 'chatCompletionStreamInit') {
        const format = message.content?.request?.response_format;
        assert.equal(format?.type, 'json_object');
        assert.equal(typeof format?.schema, 'string');
        schemas.push(format!.schema!);
        output = schemas.length === 1
          ? '{"marketSummary":"History","recommendedDirection":"Japan","successfulPatterns":["history"]}'
          : '{"title":"Japan","hook":"An island","summary":"History","inspiredByVideos":[1]}';
        cursor = 0;
      } else if (message.kind === 'completionStreamNextChunk') {
        content = undefined;
        if (cursor < output.length) {
          const chunk = output.slice(cursor, cursor + 17); cursor += 17;
          content = { choices: [{ delta: { content: chunk }, finish_reason: cursor >= output.length ? 'stop' : null }] };
        }
      }
      queueMicrotask(() => this.onmessage?.({kind: 'return', uuid: message.uuid, content}));
    }
    terminate() {}
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {gpu: {}} });
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: FakeWorker });
  try {
    const analysis = await localAnalyze(research, progress);
    assert.equal(analysis.analysis.marketSummary, 'History');
    const ideas = await localIdeas(research, analysis.analysis, progress);
    assert.equal(ideas.ideas[0]?.title, 'Japan');
    assert.deepEqual(schemas, [LOCAL_ANALYSIS_SCHEMA, LOCAL_IDEA_SCHEMA]);
    assert.equal(research.videos?.length, 10);
  } finally {
    // Dispose the cached fake engine so it cannot affect other tests.
    const pending = localAnalyze(research, progress); cancelLocalAI(); await pending.catch(() => {});
    const restore = (name: string, descriptor: PropertyDescriptor | undefined) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : Reflect.deleteProperty(globalThis, name);
    restore('window', oldWindow); restore('navigator', oldNavigator); restore('Worker', oldWorker);
  }
});

test('WebLLM xgrammar compiles both schemas and accepts their expected output shapes', async () => {
  const { LOCAL_ANALYSIS_SCHEMA, LOCAL_IDEA_SCHEMA } = await import('../src/lib/local-ai');
  // The UMD package expects a browser-style location even though its WASM also runs in Node.
  const oldLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { href: 'file:///tmp/xgrammar-test.js' } });
  try {
    await import('@mlc-ai/web-xgrammar');
    const { TokenizerInfo, GrammarCompiler, Testings } = (globalThis as unknown as { xgrammar: typeof import('@mlc-ai/web-xgrammar') }).xgrammar;
    const tokenizer = await TokenizerInfo.createTokenizerInfo(['{', '}', '"', ':', ',', 'a', ' ']);
    const compiler = await GrammarCompiler.createGrammarCompiler(tokenizer);
    try {
      for (const [schema, valid, invalid] of [
        [LOCAL_ANALYSIS_SCHEMA, '{"marketSummary":"History","recommendedDirection":"Japan","successfulPatterns":["history"],"avoidPatterns":[],"contentGaps":[]}', '{"marketSummary":42,"recommendedDirection":"Japan"}'],
        [LOCAL_IDEA_SCHEMA, '{"title":"Japan","hook":"An island","summary":"History","inspiredByVideos":[1]}', '{"title":"Japan","hook":"An island","inspiredByVideos":["one"]}'],
      ] as const) {
        // Match the exact compile options used by WebLLM 0.2.89.
        const compiled = await compiler.compileJSONSchema(schema, true, undefined, undefined, true, 16);
        const grammar = compiled.grammar();
        try {
          assert.equal(await Testings.isGrammarAcceptString(grammar, valid), true);
          assert.equal(await Testings.isGrammarAcceptString(grammar, invalid), false);
        } finally { grammar.dispose(); compiled.dispose(); }
      }
    } finally { compiler.dispose(); tokenizer.dispose(); }
  } finally {
    if (oldLocation) Object.defineProperty(globalThis, 'location', oldLocation);
    else Reflect.deleteProperty(globalThis, 'location');
  }
});
