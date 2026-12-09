/**
 * Flow chatda «Что-то пошло не так» chiqqanda kengaytma bo‘sh "next/continue"
 * yubormasligi, kutib qolgan rasmlarni raqami bilan qayta so‘rashi va
 * ketma-ket xatolardan keyin aniq xato bilan to‘xtashi kerak.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...Buffer.from('png')]);
const img = (n: number) => `https://lh3.googleusercontent.com/result-${n}`;

async function runJob(opts: { total: number; recoverAfterRetries: number | null }) {
  const store: Record<string, unknown> = {};
  const listeners: Record<string, any> = {};
  const sent: string[] = [];
  const tab = { id: 7, status: 'complete', url: 'https://flow.google.com/project/x' };
  let failures = 1; // eski xato — hisobga kirmasligi kerak
  let visible: string[] = [];
  let retries = 0;
  const chrome = {
    runtime: { onConnect: { addListener: (f: any) => (listeners.connect = f) }, onMessage: { addListener: () => {} }, getManifest: () => ({ version: 'test' }) },
    storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (o: object) => Object.assign(store, o) } },
    tabs: {
      query: async () => [tab], update: async () => tab, get: async () => tab, create: async () => tab,
      sendMessage: async (_id: number, msg: { type: string; text?: string }) => {
        if (msg.type === 'FLOW_SEND_TEXT') {
          sent.push(msg.text ?? '');
          if (sent.length === 1) { visible = [img(1), img(2)]; failures++; } // 2 ta rasm, keyin xato
          else {
            retries++;
            if (opts.recoverAfterRetries !== null && retries >= opts.recoverAfterRetries) {
              visible = Array.from({ length: opts.total }, (_, i) => img(i + 1));
            } else failures++;
          }
          return { ok: true };
        }
        if (msg.type === 'FLOW_PING' || msg.type === 'FLOW_ENSURE_PROJECT') return { ok: true };
        if (msg.type === 'FLOW_DEEP_SNAPSHOT' || msg.type === 'FLOW_SNAPSHOT_URLS') {
          return { ok: true, urls: visible, generating: false, question: { asking: false }, failures };
        }
        return { ok: false };
      },
    },
  };
  const fetchMock = async (url: string) => ({ ok: true, url, headers: { get: () => String(PNG.length) }, body: { getReader() { let done = false; return { read: async () => done ? { done: true } : (done = true, { value: new Uint8Array([...PNG, ...Buffer.from(url)]), done: false }), cancel: async () => {} }; } } });
  let clock = Date.now();
  const ctx: Record<string, unknown> = {
    chrome, fetch: fetchMock, console: { log() {}, warn() {} }, crypto: globalThis.crypto, TextEncoder, URL, AbortSignal, btoa, atob, Blob,
    setTimeout: (f: () => void) => setTimeout(f, 0),
    createImageBitmap: async () => ({ width: 1376, height: 768 }),
    Date: class extends Date { static now() { return (clock += 2000); } },
  };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  const out: Array<{ type: string; id?: string; error?: string; message?: string }> = [];
  const port: any = { name: 'nurauto', sender: { url: 'https://nurautoklentga.vercel.app/dashboard/studio' }, postMessage: (m: any) => out.push(m), onMessage: { addListener: (f: any) => (port.handler = f) } };
  listeners.connect(port);
  const items = Array.from({ length: opts.total }, (_, i) => ({ id: `s${i + 1}`, prompt: `scene ${i + 1}`, mode: 'image' }));
  await port.handler({ type: 'START', jobId: 'j1', items });
  return { out, sent };
}

test('after a Flow error the remaining images are re-requested by number, never a bare continue/next', async () => {
  const { out, sent } = await runJob({ total: 5, recoverAfterRetries: 1 });
  assert.equal(sent.length, 2);
  assert.match(sent[1]!, /#03/);
  assert.match(sent[1]!, /scene 3/);
  assert.ok(!sent.some((t) => /^(next|continue)$/i.test(t.trim())));
  assert.equal(out.filter((m) => m.type === 'ITEM').length, 5);
  assert.ok(out.some((m) => m.type === 'DONE'));
});

test('repeated Flow errors stop the job with a clear message instead of spamming', async () => {
  const { out, sent } = await runJob({ total: 5, recoverAfterRetries: null });
  assert.equal(sent.length, 1 + 3, 'master prompt + 3 retries');
  const err = out.find((m) => m.type === 'ERROR')?.error ?? '';
  assert.match(err, /Что-то пошло не так/);
  assert.match(err, /2\/5/);
  assert.ok(!out.some((m) => m.type === 'DONE'));
});
