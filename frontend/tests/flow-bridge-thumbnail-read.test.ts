/**
 * Chrome Flow Bridge (extension/background.js) bitta rasmli ishni (miniatyura)
 * soxta chrome/fetch bilan bajaradi. Flow rasm manzili storage.googleapis.com
 * ga yo‘naltirganda ham rasm saytga kelishi kerak (1.5.0 da kelmasdi).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...Buffer.from('png')]);
const GALLERY = 'https://flow.google.com/fx/api/trpc/media.getMediaUrlRedirect?name=abc';
const CHAT = 'https://lh3.googleusercontent.com/chatcopy=w400';

async function runThumbnailJob(scenario: 'redirect-ok' | 'chat-only' | 'redirect-elsewhere') {
  let snapshots = 0;
  const store: Record<string, unknown> = {};
  const listeners: Record<string, any> = {};
  const tab = { id: 7, status: 'complete', url: 'https://flow.google.com/project/x' };
  const response = (finalUrl: string) => ({ ok: true, url: finalUrl, headers: { get: () => String(PNG.length) }, body: { getReader() { let done = false; return { read: async () => done ? { done: true } : (done = true, { value: PNG, done: false }), cancel: async () => {} }; } } });
  const chrome = {
    runtime: { onConnect: { addListener: (f: any) => (listeners.connect = f) }, onMessage: { addListener: () => {} }, getManifest: () => ({ version: 'test' }) },
    storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (o: object) => Object.assign(store, o) } },
    tabs: {
      query: async () => [tab], update: async () => tab, get: async () => tab, create: async () => tab,
      sendMessage: async (_id: number, msg: { type: string }) => {
        if (msg.type === 'FLOW_PING' || msg.type === 'FLOW_ENSURE_PROJECT' || msg.type === 'FLOW_SEND_TEXT') return { ok: true };
        if (msg.type === 'FLOW_DEEP_SNAPSHOT' || msg.type === 'FLOW_SNAPSHOT_URLS') {
          snapshots++;
          const old = 'https://lh3.googleusercontent.com/old';
          return { ok: true, urls: snapshots <= 1 ? [old] : [old, GALLERY, CHAT], generating: false, question: { asking: false } };
        }
        return { ok: false, error: 'CORS' }; // content script fetch blocked
      },
    },
  };
  const fetchMock = async (url: string, opts: RequestInit) => {
    if (url === GALLERY) {
      if (opts.redirect === 'error') throw new TypeError('redirect');
      if (scenario === 'redirect-ok') return response('https://storage.googleapis.com/ai-sandbox/img.png?Signature=x');
      if (scenario === 'redirect-elsewhere') return response('https://evil.example.com/x.png');
      throw new TypeError('blocked');
    }
    if (url === CHAT && scenario === 'chat-only') return response(CHAT);
    throw new TypeError('blocked');
  };
  let clock = Date.now();
  const ctx: Record<string, unknown> = {
    chrome, fetch: fetchMock, console: { log() {}, warn() {} }, crypto: globalThis.crypto, TextEncoder, URL, AbortSignal, btoa,
    setTimeout: (f: () => void) => setTimeout(f, 1),
    Date: class extends Date { static now() { return (clock += 2000); } },
  };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  const out: Array<{ type: string; id?: string; error?: string }> = [];
  const port: any = { name: 'nurauto', sender: { url: 'https://nurautoklentga.vercel.app/dashboard/studio' }, postMessage: (m: any) => out.push(m), onMessage: { addListener: (f: any) => (port.handler = f) } };
  listeners.connect(port);
  await port.handler({ type: 'START', jobId: 'j1', items: [{ id: 'thumbnail-1', prompt: 'p', mode: 'image' }] });
  return out;
}

test('thumbnail image behind a storage.googleapis.com redirect reaches the site', async () => {
  const out = await runThumbnailJob('redirect-ok');
  assert.deepEqual(out.filter(m => m.type === 'ITEM').map(m => m.id), ['thumbnail-1']);
  assert.ok(out.some(m => m.type === 'DONE'));
});

test('when the gallery copy cannot be read, the chat-panel copy is used', async () => {
  const out = await runThumbnailJob('chat-only');
  assert.deepEqual(out.filter(m => m.type === 'ITEM').map(m => m.id), ['thumbnail-1']);
});

test('a redirect to a non-Google host is refused and the user is told how to recover', async () => {
  const out = await runThumbnailJob('redirect-elsewhere');
  assert.equal(out.filter(m => m.type === 'ITEM').length, 0);
  assert.match(out.find(m => m.type === 'ERROR')?.error ?? '', /mavjud rasmlarni olish/);
});
