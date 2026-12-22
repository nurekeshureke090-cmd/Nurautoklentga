/**
 * Flow rasmlarni har xil tartibda ko‘rsatadi (galereya yangidan eskiga).
 * Rasm oldidagi "#NN" raqami bo‘lsa, rasm aynan o‘sha kadrga tushishi kerak.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
const img = (n: number, copy = '') => `https://lh3.googleusercontent.com/result-${n}${copy}`;

async function runJob(snapshot: { urls: string[]; labels: Record<string, number> }, total: number) {
  const store: Record<string, unknown> = {};
  const listeners: Record<string, any> = {};
  const tab = { id: 7, status: 'complete', url: 'https://flow.google.com/project/x' };
  let sent = 0;
  const chrome = {
    runtime: { onConnect: { addListener: (f: any) => (listeners.connect = f) }, onMessage: { addListener: () => {} }, onStartup: { addListener: () => {} }, onInstalled: { addListener: () => {} }, getManifest: () => ({ version: 'test' }) },
    alarms: { onAlarm: { addListener: () => {} } },
    storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (o: object) => Object.assign(store, o) } },
    tabs: {
      query: async () => [tab], update: async () => tab, get: async () => tab, create: async () => tab,
      sendMessage: async (_id: number, msg: { type: string }) => {
        if (msg.type === 'FLOW_SEND_TEXT') { sent++; return { ok: true }; }
        if (msg.type === 'FLOW_PING' || msg.type === 'FLOW_ENSURE_PROJECT') return { ok: true };
        if (msg.type === 'FLOW_DEEP_SNAPSHOT' || msg.type === 'FLOW_SNAPSHOT_URLS') {
          return sent ? { ok: true, ...snapshot, generating: false, question: { asking: false }, failures: 0 } : { ok: true, urls: [], labels: {}, generating: false, question: { asking: false }, failures: 0 };
        }
        return { ok: false };
      },
    },
  };
  // "-big" nusxa: o‘sha rasm, boshqa o‘lcham (baytlari farq qiladi)
  const bytesFor = (url: string) => new Uint8Array([...PNG, ...Buffer.from(url)]);
  const fetchMock = async (url: string) => ({ ok: true, url, headers: { get: () => '64' }, body: { getReader() { let done = false; return { read: async () => done ? { done: true } : (done = true, { value: bytesFor(url), done: false }), cancel: async () => {} }; } } });
  // Soxta dHash: rasm raqamiga qarab (nusxalarda bir xil)
  let lastBlob = '';
  class FakeCanvas { getContext() { return { drawImage() {}, getImageData: () => { const n = Number(/result-(\d+)/.exec(lastBlob)?.[1] ?? 0); const d = new Uint8ClampedArray(9 * 8 * 4); for (let i = 0; i < 72; i++) d.fill(((i * 37 + n * 101) % 251), i * 4, i * 4 + 3); return { data: d }; } }; } }
  let clock = Date.now();
  const ctx: Record<string, unknown> = {
    chrome, fetch: fetchMock, console: { log() {}, warn() {} }, crypto: globalThis.crypto, TextEncoder, URL, AbortSignal, btoa, atob, Blob,
    setTimeout: (f: () => void) => setTimeout(f, 0),
    OffscreenCanvas: FakeCanvas,
    createImageBitmap: async (blob: Blob) => { lastBlob = await blob.text(); return { width: 1376, height: 768 }; },
    Date: class extends Date { static now() { return (clock += 2000); } },
  };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  const out: Array<{ type: string; id?: string; base64?: string }> = [];
  const port: any = { name: 'nurauto', sender: { url: 'https://nurautoklentga.vercel.app/dashboard/studio' }, postMessage: (m: any) => out.push(m), onMessage: { addListener: (f: any) => (port.handler = f) } };
  listeners.connect(port);
  const items = Array.from({ length: total }, (_, i) => ({ id: `s${i + 1}`, prompt: `scene ${i + 1}`, mode: 'image' }));
  await port.handler({ type: 'START', jobId: 'j1', items });
  return out.filter((m) => m.type === 'ITEM').map((m) => [m.id, Buffer.from(m.base64 ?? '', 'base64').toString().match(/result-\d+/)?.[0]]);
}

test('numbered Flow results go to their own slot even when shown newest-first', async () => {
  const urls = [img(3), img(2), img(1)];
  const got = await runJob({ urls, labels: { [img(1)]: 1, [img(2)]: 2, [img(3)]: 3 } }, 3);
  assert.deepEqual(new Map(got as Array<[string, string]>), new Map([['s1', 'result-1'], ['s2', 'result-2'], ['s3', 'result-3']]));
});

test('a second copy of the same image (gallery + chat) does not take another slot', async () => {
  const urls = [img(2, '-big'), img(1), img(2), img(3)];
  const got = await runJob({ urls, labels: { [img(1)]: 1, [img(2)]: 2, [img(3)]: 3 } }, 3);
  assert.equal(got.length, 3);
  assert.deepEqual(new Map(got as Array<[string, string]>), new Map([['s1', 'result-1'], ['s2', 'result-2'], ['s3', 'result-3']]));
});
