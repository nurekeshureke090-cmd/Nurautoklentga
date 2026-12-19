/**
 * Extension 1.9.0: Pavo AI video runs in a minimized window, retries, and reports failed clips.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const EXT = path.join(__dirname, '../../extension');
const BG = fs.readFileSync(path.join(EXT, 'background.js'), 'utf8');
const HOOK = fs.readFileSync(path.join(EXT, 'pavo-hook.js'), 'utf8');
const AGENT = fs.readFileSync(path.join(EXT, 'pavo-agent.js'), 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const FLOW_EXT = fs.readFileSync(path.join(__dirname, '../src/lib/flow-extension.ts'), 'utf8');
const BRIDGE_VERSION = /CHROME_BRIDGE_VERSION = '([\d.]+)'/.exec(FLOW_EXT)![1];

test('manifest matches the bridge version and wires the Pavo scripts', () => {
  assert.equal(MANIFEST.version, BRIDGE_VERSION);
  assert.ok(MANIFEST.host_permissions.includes('https://app.pavo-ai.work/*'));
  assert.ok(MANIFEST.host_permissions.includes('https://*.pavo-ai.work/*'));
  const hook = MANIFEST.content_scripts.find((c: any) => c.js.includes('pavo-hook.js'));
  assert.equal(hook.world, 'MAIN');
  assert.equal(hook.run_at, 'document_start');
  assert.ok(MANIFEST.content_scripts.some((c: any) => c.js.includes('pavo-agent.js') && c.matches.includes('https://app.pavo-ai.work/*')));
  const zip = fs.readFileSync(path.join(__dirname, `../public/extension/nurauto-flow-extension-v${BRIDGE_VERSION}.zip`));
  for (const name of ['pavo-agent.js', 'pavo-hook.js', 'manifest.json']) assert.ok(zip.includes(Buffer.from(name)), name);
  assert.ok(fs.existsSync(path.join(__dirname, '../public/extension/nurauto-flow-extension.zip')));
});

test('pavo-hook extracts unescaped, unique video urls and ignores images', () => {
  const ctx: Record<string, any> = {};
  vm.createContext(ctx);
  vm.runInContext(HOOK, ctx);
  const extract = ctx.__nurPavoExtract as (t: string) => string[];
  const json = '{"a":"https:\\/\\/cdn.x.com\\/a.mp4?sig=1","b":"https://cdn.x.com/a.mp4?sig=1","c":"https://cdn.x.com/p.jpg","d":"https://cdn.x.com/b.webm"}';
  assert.deepEqual([...extract(json)], ['https://cdn.x.com/a.mp4?sig=1', 'https://cdn.x.com/b.webm']);
  assert.equal(extract('nothing here').length, 0);
});

test('pavo-agent loads in a stub sandbox without touching the page', () => {
  const ctx: Record<string, any> = {
    window: { addEventListener() {} }, document: { querySelectorAll: () => [] }, location: { host: 'app.pavo-ai.work', href: 'https://app.pavo-ai.work/', pathname: '/' },
    chrome: { runtime: { onMessage: { addListener: (f: any) => (ctx.listener = f) } } }, console: { log() {} }, getComputedStyle: () => ({}),
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(AGENT, ctx);
  let reply: any;
  ctx.listener({ type: 'PAVO_STATUS' }, {}, (r: any) => (reply = r));
  assert.equal(reply.state, 'idle');
  ctx.listener({ type: 'PAVO_PING' }, {}, (r: any) => (reply = r));
  assert.equal(reply.ok, true);
  assert.equal(reply.hasPrompt, false);
});

test('background runs Pavo only from trusted sites, in a minimized unfocused window', () => {
  assert.match(BG, /PAVO_START/);
  assert.match(BG, /\^pavo-/);
  const start = BG.indexOf("msg?.type === 'PAVO_START'");
  assert.ok(start > 0);
  assert.match(BG.slice(start, start + 700), /trustedSiteSender\(port\)/);
  assert.match(BG, /chrome\.windows\.create\(\{ url: PAVO_URL, focused: false, state: 'minimized' \}\)/);
  const from = BG.indexOf('async function ensurePavoHiddenTab');
  const login = BG.indexOf('async function showPavoLogin');
  const run = BG.indexOf('async function runPavoJob');
  const end = BG.indexOf('/* ---------- AutoPilot local scheduler ---------- */', run);
  assert.ok(from > 0 && login > from && run > login && end > run);
  assert.doesNotMatch(BG.slice(from, login), /active:\s*true/);
  assert.doesNotMatch(BG.slice(run, end), /active:\s*true/);
  assert.match(BG.slice(login, run), /focused: true/);
});

test('isolated documentary hook submits only once and keeps its own window for recovery', async () => {
  const start=BG.indexOf('async function runPavoJob');
  const end=BG.indexOf('/* ---------- AutoPilot local scheduler ---------- */',start);
  const emits:any[]=[];let submits=0, removed=0, originalUsed=0;
  const context:Record<string,any>={
    jobs:new Map(), PAVO_MAX_ATTEMPTS:3, PAVO_POLL_MS:1, Date,
    createIsolatedPavoTab:async()=>({tabId:42,createdWindowId:5}),
    ensurePavoHiddenTab:async()=>{originalUsed++;return {tabId:99};},
    pingPavo:async()=>({ok:true}),
    chrome:{tabs:{sendMessage:async(_id:number,m:any)=>{if(m.type==='PAVO_SUBMIT'){submits++;return {ok:false,error:'ambiguous'};}return {ok:true};},reload:async()=>{}},windows:{remove:async()=>{removed++;}}},
    sleep:async()=>{}, waitForTabReady:async()=>{}, showPavoLogin:async()=>{}, console,
  };
  vm.createContext(context);vm.runInContext(BG.slice(start,end)+'\nthis.run=runPavoJob;',context);
  await context.run('pavo-hook',[{id:'hook-1',prompt:'example'}],{isolate:true},(x:any)=>emits.push(x));
  assert.equal(submits,1);assert.equal(removed,0);assert.equal(originalUsed,0);
  assert.ok(emits.some(x=>x.type==='PAVO_ITEM_FAILED'));
});
