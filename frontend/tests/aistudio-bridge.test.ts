/**
 * Kengaytma (v1.8.0) Google AI Studio’dan ovoz olib keladi: faqat ishonchli saytdan,
 * har bir bo‘lak alohida, limit xatosida kutib qayta uradi, oxirida sayt tabiga qaytadi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(__dirname, '../../extension/manifest.json'), 'utf8'));

function load(speak: (msg: any) => any) {
  const listeners: Record<string, any> = {};
  const spoken: any[] = [];
  const activated: number[] = [];
  const tab = { id: 9, status: 'complete', url: 'https://aistudio.google.com/generate-speech' };
  const windows: any[] = [];
  const chrome = {
    runtime: { onStartup: { addListener: () => {} }, onInstalled: { addListener: () => {} }, onConnect: { addListener: (f: any) => (listeners.connect = f) }, onMessage: { addListener: () => {} }, getManifest: () => ({ version: '1.8.0' }) },
    storage: { local: { get: async () => ({}), set: async () => {} } },
    alarms: { onAlarm: { addListener: () => {} } },
    scripting: { executeScript: async () => [] },
    windows: { create: async (options: any) => { windows.push(options); return { id: 50, tabs: [tab] }; } },
    tabs: {
      query: async () => [tab], get: async () => tab, create: async () => tab,
      update: async (id: number) => { activated.push(id); return tab; },
      sendMessage: async (_id: number, msg: any) => {
        if (msg.type === 'AISTUDIO_PING') return { ok: true };
        if (msg.type === 'AISTUDIO_SPEAK') { spoken.push(msg); return speak(msg); }
        return { ok: false };
      },
    },
  };
  const ctx: Record<string, unknown> = { chrome, console: { log() {}, warn() {} }, URL, setTimeout: (f: () => void) => setTimeout(f, 0), Date };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  const run = async (url: string, msg: any) => {
    const out: any[] = [];
    const port: any = { name: 'nurauto', sender: { url, tab: { id: 3 } }, postMessage: (m: any) => out.push(m), onMessage: { addListener: (f: any) => (port.handler = f) } };
    listeners.connect(port);
    await port.handler(msg);
    return out;
  };
  return { run, spoken, activated, windows };
}

test('manifest injects the AI Studio agent', () => {
  assert.ok(Number(MANIFEST.version.split('.')[1]) >= 8);
  assert.ok(MANIFEST.host_permissions.includes('https://aistudio.google.com/*'));
  assert.ok(MANIFEST.content_scripts.some((c: any) => c.matches.includes('https://aistudio.google.com/*') && c.js.includes('aistudio-agent.js')));
});

test('speaks every item in order with the chosen voice and style, then returns to the site tab', async () => {
  const b = load(() => ({ ok: true, base64: 'UklGRg==', mimeType: 'audio/wav' }));
  const out = await b.run('https://nurautoklentga.vercel.app/dashboard/roblox', { type: 'TTS_START', jobId: 'tts-1', voice: 'Puck', style: 'gamer talk', items: [{ id: '0', text: 'okay watch this' }, { id: '1', text: 'no way!' }] });
  assert.deepEqual(b.spoken.map((m) => [m.text, m.voice, m.style]), [['okay watch this', 'Puck', 'gamer talk'], ['no way!', 'Puck', 'gamer talk']]);
  assert.deepEqual(out.filter((m) => m.type === 'TTS_ITEM').map((m) => m.id), ['0', '1']);
  assert.equal(out.at(-1).type, 'TTS_DONE');
  assert.ok(out.every((m) => m.jobId === 'tts-1'));
  assert.equal(b.activated.at(-1), 3);
});

test('untrusted sites cannot use the AI Studio account; unknown voices are rejected', async () => {
  const b = load(() => ({ ok: true, base64: 'UklGRg==' }));
  const denied = await b.run('https://evil.vercel.app/', { type: 'TTS_START', jobId: 'tts-2', voice: 'Puck', items: [{ id: '0', text: 'hi' }] });
  assert.deepEqual(denied.map((m) => m.type), ['TTS_ERROR']);
  assert.equal(b.spoken.length, 0);
  const unknown = await b.run('http://localhost:3000/dashboard/audio', { type: 'TTS_START', jobId: 'tts-3', voice: '<script>', items: [{ id: '0', text: 'hi' }] });
  assert.equal(unknown.at(-1).type, 'TTS_ERROR');
  assert.equal(b.spoken.length, 0);
});

test('quota error waits and retries; other errors stop with the page diagnostics', async () => {
  let n = 0;
  const b = load(() => (++n === 1 ? { ok: false, quota: true, error: 'quota' } : { ok: true, base64: 'UklGRg==' }));
  const out = await b.run('https://nurautoklentga.vercel.app/', { type: 'TTS_START', jobId: 'tts-4', voice: 'Kore', items: [{ id: '0', text: 'hi' }] });
  assert.equal(b.spoken.length, 2);
  assert.equal(out.at(-1).type, 'TTS_DONE');
  const c = load(() => ({ ok: false, error: 'Matn maydoni topilmadi. url=/x' }));
  const bad = await c.run('https://nurautoklentga.vercel.app/', { type: 'TTS_START', jobId: 'tts-5', voice: 'Kore', items: [{ id: '0', text: 'hi' }] });
  assert.equal(bad.at(-1).type, 'TTS_ERROR');
  assert.match(bad.at(-1).error, /Matn maydoni topilmadi/);
});


test('background speech uses an owned minimized window without activating user tabs', async () => {
  const b = load(() => ({ ok: true, base64: 'UklGRg==' }));
  const out = await b.run('https://nurautoklentga.vercel.app/', { type: 'TTS_START', jobId: 'tts-background-1', voice: 'Charon', background: true, items: [{id:'0',text:'history'}] });
  assert.equal(out.at(-1).type, 'TTS_DONE');
  assert.equal(b.windows.length,1);
  assert.equal(b.windows[0].state,'minimized');
  assert.equal(b.windows[0].focused,false);
  assert.deepEqual(b.activated,[]);
});

test('concurrent speech jobs are rejected rather than changing an active job', async () => {
  let complete:((v:any)=>void) | undefined;
  const b=load(()=>new Promise(resolve=>{complete=resolve;}));
  const first=b.run('https://nurautoklentga.vercel.app/',{type:'TTS_START',jobId:'tts-busy-a',background:true,voice:'Charon',items:[{id:'0',text:'first'}]});
  for(let i=0;i<30 && !complete;i++) await new Promise(r=>setTimeout(r,2));
  assert.ok(complete);
  const second=await b.run('https://nurautoklentga.vercel.app/',{type:'TTS_START',jobId:'tts-busy-b',background:true,voice:'Charon',items:[{id:'0',text:'second'}]});
  assert.equal(second.at(-1).type,'TTS_ERROR');
  assert.match(second.at(-1).error,/Boshqa AI Studio/);
  complete!({ok:true,base64:'UklGRg=='});
  assert.equal((await first).at(-1).type,'TTS_DONE');
});

test('Bodi is forwarded as the explicit voice, never replaced by a default', async () => {
  const b = load(() => ({ ok: true, base64: 'UklGRg==' }));
  const out = await b.run('https://nurautoklentga.vercel.app/', { type: 'TTS_START', jobId: 'tts-bodi', voice: 'Bodi', items: [{ id: '0', text: 'hi' }] });
  assert.equal(out.at(-1).type, 'TTS_DONE');
  assert.equal(b.spoken[0].voice, 'Bodi');
});
