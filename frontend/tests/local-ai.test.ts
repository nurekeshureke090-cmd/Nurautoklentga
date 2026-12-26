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

test('disposed WebGPU error recommends in-place Server AI recovery without refreshing', async () => {
  const { localAIError } = await import('../src/lib/local-ai');
  const message = localAIError('Error: Object has already been disposed').message;
  assert.match(message, /Server AI bilan davom ettirish/);
  assert.match(message, /shu oynada saqlangan/);
  assert.match(message, /qayta qidirish shart emas/);
  assert.doesNotMatch(message, /sahifani yangilang/i);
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

test('WebLLM streams analysis and ideas without activating the grammar matcher', async () => {
  const { cancelLocalAI } = await import('../src/lib/local-ai');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  let requests = 0;
  let output = '', cursor = 0;
  class FakeWorker {
    onmessage?: (message: unknown) => void;
    addEventListener() {}
    postMessage(message: {kind: string; uuid: string; content?: {request?: {response_format?: {type?: string; schema?: string}}}}) {
      let content: unknown = null;
      if (message.kind === 'chatCompletionStreamInit') {
        const format = message.content?.request?.response_format;
        assert.equal(format, undefined);
        requests++;
        output = requests === 1 ? 'malformed output' : requests === 2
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
    assert.equal(requests, 3);
    assert.equal(research.videos?.length, 10);
  } finally {
    // Dispose the cached fake engine so it cannot affect other tests.
    const pending = localAnalyze(research, progress); cancelLocalAI(); await pending.catch(() => {});
    const restore = (name: string, descriptor: PropertyDescriptor | undefined) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : Reflect.deleteProperty(globalThis, name);
    restore('window', oldWindow); restore('navigator', oldNavigator); restore('Worker', oldWorker);
  }
});


test('invalid local model output is retried once and remains validated', async () => {
  let calls = 0;
  const stages: string[] = [];
  const result = await localAnalyze(research, message => stages.push(message), async (prompt) => {
    calls++;
    if (calls === 1) return 'not JSON';
    assert.match(prompt, /last answer was invalid/);
    return '{"marketSummary":"History","recommendedDirection":"Japan"}';
  });
  assert.equal(result.analysis.marketSummary, 'History');
  assert.equal(calls, 2);
  assert.ok(stages.some(stage => stage.includes('qayta tayyorlamoqda')));
  calls = 0;
  await assert.rejects(localAnalyze(research, progress, async () => { calls++; return '{"marketSummary":""}'; }), /yetarli/);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(localAnalyze(research, progress, async () => { calls++; throw new Error('Lokal AI bekor qilindi.'); }), /bekor qilindi/);
  assert.equal(calls, 1);
  assert.equal(research.videos?.length, 10);
});

test('worker reports safe bundle locations for the disposed-object error', async () => {
  const { disposedObjectDiagnostic, DiagnosticWorkerHandler } = await import('../src/lib/local-ai-worker-diagnostics');
  const error = new Error('Object has already been disposed');
  error.stack = 'Error: Object has already been disposed\n    at fn (https://example.test/_next/static/chunks/abc123.js:1:250)\n    at other (https://example.test/_next/static/chunks/def456.js:1:300)\n    at private (/home/private/token.js:2:3)';
  const result = disposedObjectDiagnostic(error);
  assert.equal(result, 'Error: Object has already been disposed | trace abc123.js:1:250 > def456.js:1:300');
  assert.doesNotMatch(result!, /example\.test|home|private|token/);
  assert.equal(disposedObjectDiagnostic(new Error('another error')), undefined);
  assert.equal(disposedObjectDiagnostic('Object has already been disposed'), undefined);
  const handler = new DiagnosticWorkerHandler();
  const messages: unknown[] = [];
  handler.postMessage = (message: unknown) => { messages.push(message); };
  await handler.handleTask('1', async () => { throw error; });
  await handler.handleTask('2', async () => 'ok');
  await handler.handleTask('3', async () => { throw new Error('GPU lost'); });
  assert.deepEqual(messages, [
    {kind: 'throw', uuid: '1', content: result},
    {kind: 'return', uuid: '2', content: 'ok'},
    {kind: 'throw', uuid: '3', content: 'Error: GPU lost'},
  ]);
});

test('incompatible GPU error gives actionable advice without promising a fix', async () => {
  const { localAIError } = await import('../src/lib/local-ai');
  const message=localAIError('Unable to find a compatible GPU').message;
  assert.match(message, /Mos GPU topilmadi/);
  assert.match(message, /Server AI/);
  assert.match(message, /tadqiqot o‘chirilmaydi/);
});

test('local Horror text uses the WebLLM worker for plain narration and supports abort', async () => {
  const { localHorrorText } = await import('../src/lib/local-ai');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  let output = '', cursor = 0, requestSystem = '', initialized: (()=>void) | undefined;
  let pause = false;
  class FakeWorker {
    onmessage?: (message: unknown) => void;
    addEventListener() {}
    terminate() {}
    postMessage(message: {kind: string; uuid: string; content?: {request?: {messages?: Array<{role:string;content:string}>}}}) {
      if (message.kind === 'chatCompletionStreamInit') {
        requestSystem = message.content?.request?.messages?.[0]?.content ?? '';
        output = 'The old door opened slowly.'; cursor = 0;
        if (pause) { initialized?.(); return; }
      }
      let content: unknown = null;
      if (message.kind === 'completionStreamNextChunk') {
        content = cursor < output.length ? {choices:[{delta:{content:output.slice(cursor)},finish_reason:'stop'}]} : undefined;
        cursor = output.length;
      }
      queueMicrotask(() => this.onmessage?.({kind:'return',uuid:message.uuid,content}));
    }
  }
  Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{}}});
  Object.defineProperty(globalThis,'Worker',{configurable:true,value:FakeWorker});
  try {
    const text=await localHorrorText('Write a narration',700,()=>{});
    assert.equal(text,'The old door opened slowly.');
    assert.match(requestSystem,/horror-story writing assistant/);
    const started=new Promise<void>(resolve=>{initialized=resolve;}); pause=true;
    const controller=new AbortController();
    const pending=localHorrorText('Another story',700,()=>{},controller.signal);
    await started; controller.abort();
    await assert.rejects(pending,(error:unknown)=>error instanceof DOMException && error.name==='AbortError');
  } finally {
    const restore=(name:string, descriptor:PropertyDescriptor|undefined)=>descriptor?Object.defineProperty(globalThis,name,descriptor):Reflect.deleteProperty(globalThis,name);
    restore('window',oldWindow);restore('navigator',oldNavigator);restore('Worker',oldWorker);
  }
});
