import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../extension/background.js', import.meta.url), 'utf8');
function background() {
  let handler;
  let saved = {};
  const chrome = {
    tabs: { query: async () => [{ id: 1 }, { id: 2 }] },
    storage: { local: { get: async () => ({ settings: saved }), set: async (value) => { saved = value.settings; } } },
    runtime: {
      getManifest: () => ({ version: '1.4.3' }),
      onMessage: { addListener: (fn) => { handler = fn; } },
      onConnect: { addListener: () => {} },
    },
  };
  vm.runInNewContext(source, { chrome, console, setTimeout, clearTimeout });
  const send = (message) => new Promise((resolve) => handler(message, {}, resolve));
  return { send };
}

test('desktop popup GET_STATUS returns defaults and real Flow tab count', async () => {
  const { send } = background();
  const status = await send({ type: 'GET_STATUS' });
  assert.equal(status.flowTabs, 2);
  assert.equal(status.activeJobs, 0);
  assert.equal(status.settings.itemTimeoutMs, 180000);
});

test('desktop popup SAVE_SETTINGS persists settings returned by status', async () => {
  const { send } = background();
  const response = await send({ type: 'SAVE_SETTINGS', settings: { batchSize: 7 } });
  assert.equal(response.ok, true);
  const status = await send({ type: 'GET_STATUS' });
  assert.equal(status.settings.batchSize, 7);
  assert.equal(status.settings.itemTimeoutMs, 180000);
});

const agentSource = readFileSync(new URL('../../extension/flow-agent.js', import.meta.url), 'utf8');
const messageHelpers = agentSource.slice(agentSource.indexOf('  function normalizePrompt('), agentSource.indexOf('  function setInputValue('));
const sendCode = agentSource.slice(agentSource.indexOf('  let configuredWorkspace = null;'), agentSource.indexOf('\n  chrome.runtime.onMessage.addListener'));
function agentHarness({ oldMessages = [], echoOnClick = false, failInsert = false, hasButton = true, echoOnEnter = false } = {}) {
  const messages = [...oldMessages]; let clicks = 0, enters = 0;
  const input = { isContentEditable: true, innerText: '', textContent: '', focus() {}, dispatchEvent(event) { if (event.type === 'keydown') { enters++; if (echoOnEnter) messages.push({ nodeValue: input.textContent, parentElement: { closest: () => null } }); } } };
  const context = vm.createContext({
    location: { pathname: '/project/a', search: '' }, console,
    ensureProjectWorkspace: async () => ({ input }), configureFlow: async () => {},
    isFlowGenerating: () => false,
    setInputValue: (_el, text) => { input.innerText = input.textContent = failInsert ? text.slice(0, -1) : text; },
    findSubmitButton: () => hasButton ? ({}) : null,
    KeyboardEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    simulateClick: () => { clicks++; if (echoOnClick) messages.push({ nodeValue: input.textContent, parentElement: { closest: () => null } }); },
    getGeneratedImageUrls: () => [], sleep: async () => {},
    NodeFilter: { SHOW_TEXT: 4 },
    document: { body: {}, createTreeWalker: () => { let i = 0; return { nextNode() { this.currentNode = messages[i++] ?? null; return !!this.currentNode; } }; } },
  });
  vm.runInContext(`${messageHelpers}\n${sendCode}\nthis.send = sendChatPrompt;`, context);
  return { context, getClicks: () => clicks, getEnters: () => enters };
}

test('desktop recognizes a newly echoed prompt without submitting a second time', async () => {
  const { context, getClicks } = agentHarness({ echoOnClick: true });
  const result = await context.send('Prompt for image', {});
  assert.equal(result.ok, true);
  assert.equal(getClicks(), 1);
});

test('unconfirmed desktop click returns an ambiguous outcome rather than resubmitting', async () => {
  const prior = { nodeValue: 'Prompt for image', parentElement: { closest: () => null } };
  const { context, getClicks } = agentHarness({ oldMessages: [prior] });
  const result = await context.send('Prompt for image', {});
  assert.equal(result.ok, false);
  assert.equal(result.clicked, true);
  assert.equal(getClicks(), 1);
});

test('desktop uses Enter once when the submit icon is not identifiable and watches for results', async () => {
  const { context, getClicks, getEnters } = agentHarness({ hasButton: false });
  const result = await context.send('Prompt for image', {});
  assert.equal(result.ok, false);
  assert.equal(result.clicked, true);
  assert.equal(getClicks(), 0);
  assert.equal(getEnters(), 1);
});

test('a message echoed after fallback Enter is recognized without a second send', async () => {
  const { context, getClicks, getEnters } = agentHarness({ hasButton: false, echoOnEnter: true });
  const result = await context.send('Prompt for image', {});
  assert.equal(result.ok, true);
  assert.equal(getClicks(), 0);
  assert.equal(getEnters(), 1);
});

test('a truncated prompt is never submitted via fallback Enter', async () => {
  const { context, getEnters } = agentHarness({ hasButton: false, failInsert: true });
  const result = await context.send('Do not truncate', {});
  assert.equal(result.ok, false);
  assert.equal(result.clicked, undefined);
  assert.equal(getEnters(), 0);
});

test('desktop never clicks a truncated prompt', async () => {
  const { context, getClicks } = agentHarness({ failInsert: true });
  const result = await context.send('Do not truncate', {});
  assert.equal(result.ok, false);
  assert.equal(result.clicked, undefined);
  assert.equal(getClicks(), 0);
});

async function runDesktopJob({ snapshotFails = false, sendResult = { ok: false, clicked: true } } = {}) {
  let onConnect, onPortMessage, sends = 0, snapshots = 0;
  const events = [];
  let done;
  const finished = new Promise((resolve) => { done = resolve; });
  const chrome = {
    tabs: {
      query: async () => [{ id: 1 }], update: async () => {},
      sendMessage: async (_id, msg) => {
        if (msg.type === 'FLOW_PING' || msg.type === 'FLOW_ENSURE_PROJECT') return { ok: true };
        if (msg.type === 'FLOW_SNAPSHOT_URLS') { snapshots++; return snapshotFails ? null : { ok: true, urls: snapshots === 1 ? ['existing'] : ['existing', 'new-image'], generating: false }; }
        if (msg.type === 'FLOW_SEND_TEXT') { sends++; return sendResult; }
        if (msg.type === 'FLOW_FETCH_IMAGE') return { ok: true, base64: 'bmV3', mimeType: 'image/png' };
        throw new Error('unexpected message');
      },
    },
    storage: { local: { get: async () => ({ settings: {} }), set: async () => {} } },
    runtime: { onConnect: { addListener(fn) { onConnect = fn; } }, onMessage: { addListener() {} } },
  };
  vm.runInNewContext(source, { chrome, console, setTimeout: (fn) => queueMicrotask(fn), clearTimeout, Date });
  onConnect({ name: 'nurauto', onMessage: { addListener(fn) { onPortMessage = fn; } }, postMessage(event) { events.push(event); if (event.type === 'DONE' || event.type === 'ERROR') done(); } });
  void onPortMessage({ type: 'START', jobId: 'test', items: [{ id: 'thumbnail-1', prompt: 'prompt' }] });
  await finished;
  return { events, sends, snapshots };
}

test('a late Flow image is captured after an unconfirmed click without a duplicate submission', async () => {
  const { events, sends } = await runDesktopJob();
  assert.equal(sends, 1);
  assert.ok(events.some((e) => e.type === 'PROGRESS' && /tasdiqlanmadi/.test(e.message)));
  assert.equal(events.find((e) => e.type === 'ITEM')?.id, 'thumbnail-1');
  assert.equal(events.at(-1).type, 'DONE');
});

test('if the baseline snapshot is unavailable no prompt is submitted', async () => {
  const { events, sends } = await runDesktopJob({ snapshotFails: true });
  assert.equal(sends, 0);
  assert.equal(events.at(-1).type, 'ERROR');
  assert.match(events.at(-1).error, /yuborilmadi/);
});

test('a definite pre-submit error aborts rather than pretending to wait for a result', async () => {
  const { events, sends, snapshots } = await runDesktopJob({ sendResult: { ok: false, error: 'bad input' } });
  assert.equal(sends, 1);
  assert.equal(snapshots, 1);
  assert.equal(events.at(-1).type, 'ERROR');
});


test('failed continuation keeps watching and captures later results without retrying', async () => {
  let onConnect, onPortMessage, sends = 0, snapshots = 0, now = 0, pollsAfterContinue = 0;
  const events = [];
  let resolveFinished;
  const finished = new Promise((resolve) => { resolveFinished = resolve; });
  const chrome = {
    tabs: {
      query: async () => [{ id: 1 }], update: async () => {},
      sendMessage: async (_id, msg) => {
        if (msg.type === 'FLOW_PING' || msg.type === 'FLOW_ENSURE_PROJECT') return { ok: true };
        if (msg.type === 'FLOW_SNAPSHOT_URLS') {
          snapshots++;
          if (snapshots === 1) return { ok: true, urls: [], generating: false };
          if (sends >= 2) pollsAfterContinue++;
          const count = pollsAfterContinue >= 12 ? 7 : 6;
          return { ok: true, urls: Array.from({ length: count }, (_, i) => `image-${i}`), generating: false };
        }
        if (msg.type === 'FLOW_SEND_TEXT') { sends++; return sends === 1 ? { ok: true } : { ok: false, error: 'no button' }; }
        if (msg.type === 'FLOW_FETCH_IMAGE') return { ok: true, base64: 'aW1hZ2U=', mimeType: 'image/png' };
        throw new Error('unexpected message');
      },
    },
    storage: { local: { get: async () => ({ settings: {} }), set: async () => {} } },
    runtime: { onConnect: { addListener(fn) { onConnect = fn; } }, onMessage: { addListener() {} } },
  };
  const FakeDate = class extends Date { static now() { return now; } };
  vm.runInNewContext(source, { chrome, console, setTimeout: (fn, ms) => { now += ms; queueMicrotask(fn); }, clearTimeout, Date: FakeDate });
  onConnect({ name: 'nurauto', onMessage: { addListener(fn) { onPortMessage = fn; } }, postMessage(event) { events.push(event); if (event.type === 'DONE' || event.type === 'ERROR') resolveFinished(); } });
  void onPortMessage({ type: 'START', jobId: 'test', items: Array.from({ length: 7 }, (_, i) => ({ id: String(i), prompt: `prompt ${i}` })) });
  await finished;
  assert.equal(sends, 2);
  assert.ok(pollsAfterContinue >= 12);
  assert.equal(events.filter((e) => e.type === 'ITEM').length, 7);
  assert.ok(events.some((e) => e.type === 'PROGRESS' && /Davom ettirish tasdiqlanmadi/.test(e.message)));
  assert.equal(events.at(-1).type, 'DONE');
});

function mediaHarness(fetchImpl) {
  const context = vm.createContext({
    chrome: {runtime:{onConnect:{addListener(){}},onMessage:{addListener(){}}}},
    console, URL, Uint8Array, AbortSignal, fetch: fetchImpl, btoa, setTimeout, clearTimeout,
  });
  vm.runInContext(`${source}\nthis.allowedMediaUrl = allowedMediaUrl; this.fetchObservedImage = fetchObservedImage;`, context);
  return context;
}

test('desktop worker fallback reads only an observed, allowlisted Google HTTPS image without redirects', async () => {
  let calls = 0;
  const png = new Uint8Array([137,80,78,71,13,10,26,10,1,2,3]);
  const ctx = mediaHarness(async (url, init) => {
    calls++; assert.equal(url, 'https://lh3.googleusercontent.com/image?signature=private');
    assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'include');
    return new Response(png, {status: 200, headers:{'content-type':'application/octet-stream'}});
  });
  const result = await ctx.fetchObservedImage('https://lh3.googleusercontent.com/image?signature=private');
  assert.equal(result.mimeType, 'image/png'); assert.equal(result.base64, Buffer.from(png).toString('base64'));
  for (const bad of ['https://evil.googleusercontent.com.attacker.test/image', 'http://lh3.googleusercontent.com/a', 'https://user@lh3.googleusercontent.com/a', 'https://lh3.googleusercontent.com:444/a', 'blob:https://labs.google/123', 'data:image/png;base64,a']) {
    assert.equal(ctx.allowedMediaUrl(bad), false); assert.equal(await ctx.fetchObservedImage(bad), null);
  }
  assert.equal(calls, 1);
});

test('desktop fallback rejects non-images, oversized results and network errors', async () => {
  for (const response of [new Response('<html>error</html>'), new Response(new Uint8Array([137,80,78,71,13,10,26,10]),{headers:{'content-length':String(16*1024*1024)}})]) {
    const ctx = mediaHarness(async () => response);
    assert.equal(await ctx.fetchObservedImage('https://lh3.googleusercontent.com/image'), null);
  }
  const ctx = mediaHarness(async () => { throw new Error('signed url or secret'); });
  assert.equal(await ctx.fetchObservedImage('https://lh3.googleusercontent.com/image'), null);
});

test('desktop agent uses only the exact already-displayed image for canvas recovery', async () => {
  const start = agentSource.indexOf('  function imageMime('), end = agentSource.indexOf('  /** Sozlash har loyihada', start);
  const img = {currentSrc:'blob:https://labs.google/existing', complete:true, naturalWidth:5, naturalHeight:3};
  let draws = 0;
  const context = vm.createContext({
    Uint8Array, AbortSignal, btoa,
    fetch: async () => { throw new Error('fetch blocked'); },
    document: {querySelectorAll: () => [img], createElement: () => ({getContext: () => ({drawImage: (value) => { assert.equal(value,img); draws++; }}), toDataURL: () => 'data:image/png;base64,cG5n'})},
  });
  vm.runInContext(`${agentSource.slice(start,end)}\nthis.recoverImage = recoverImage;`, context);
  const result = await context.recoverImage(img.currentSrc);
  assert.equal(result.base64,'cG5n'); assert.equal(result.mimeType,'image/png'); assert.equal(draws,1);
  await assert.rejects(() => context.recoverImage('blob:https://labs.google/unrelated'));
});

test('blocked image read falls back to worker without sending the prompt twice', async () => {
  let onConnect, onPortMessage, sends=0, snapshots=0, fetches=0;
  const events=[]; let resolveFinished;
  const finished=new Promise(resolve => { resolveFinished=resolve; });
  const chrome={
    tabs:{query:async()=>[{id:1}],update:async()=>{},sendMessage:async(_id,msg)=>{
      if(msg.type==='FLOW_PING'||msg.type==='FLOW_ENSURE_PROJECT')return {ok:true};
      if(msg.type==='FLOW_SNAPSHOT_URLS')return {ok:true,urls:++snapshots===1?[]:['https://lh3.googleusercontent.com/observed'],generating:false};
      if(msg.type==='FLOW_SEND_TEXT'){sends++;return {ok:true};}
      if(msg.type==='FLOW_FETCH_IMAGE')return {ok:false};
      throw new Error('unexpected message');
    }},
    storage:{local:{get:async()=>({settings:{}}),set:async()=>{}}},
    runtime:{onConnect:{addListener(fn){onConnect=fn;}},onMessage:{addListener(){}}},
  };
  const png=new Uint8Array([137,80,78,71,13,10,26,10,1]);
  vm.runInNewContext(source,{chrome,console,URL,Uint8Array,AbortSignal,btoa,fetch:async(url)=>{fetches++; assert.equal(url,'https://lh3.googleusercontent.com/observed'); return new Response(png);},setTimeout:fn=>queueMicrotask(fn),clearTimeout,Date});
  onConnect({name:'nurauto',onMessage:{addListener(fn){onPortMessage=fn;}},postMessage(event){events.push(event);if(event.type==='DONE'||event.type==='ERROR')resolveFinished();}});
  void onPortMessage({type:'START',jobId:'test',items:[{id:'thumbnail-1',prompt:'prompt'}]});
  await finished;
  assert.equal(sends,1);assert.equal(fetches,1);assert.equal(events.find(e=>e.type==='ITEM')?.mimeType,'image/png');assert.equal(events.at(-1).type,'DONE');
});

test('unreadable result fails without retrying generation or fabricating an image', async () => {
  let onConnect,onPortMessage,sends=0,snapshots=0,reads=0; const events=[];let finish;
  const finished=new Promise(resolve=>{finish=resolve;});
  const chrome={tabs:{query:async()=>[{id:1}],update:async()=>{},sendMessage:async(_id,msg)=>{
    if(msg.type==='FLOW_PING'||msg.type==='FLOW_ENSURE_PROJECT')return {ok:true};
    if(msg.type==='FLOW_SNAPSHOT_URLS')return {ok:true,urls:++snapshots===1?[]:['blob:https://labs.google/unreadable'],generating:false};
    if(msg.type==='FLOW_SEND_TEXT'){sends++;return {ok:true};}
    if(msg.type==='FLOW_FETCH_IMAGE'){reads++;return {ok:false};}
  }},storage:{local:{get:async()=>({settings:{}})}},runtime:{onConnect:{addListener(fn){onConnect=fn;}},onMessage:{addListener(){}}}};
  vm.runInNewContext(source,{chrome,console,URL,setTimeout:fn=>queueMicrotask(fn),clearTimeout,Date});
  onConnect({name:'nurauto',onMessage:{addListener(fn){onPortMessage=fn;}},postMessage(event){events.push(event);if(event.type==='DONE'||event.type==='ERROR')finish();}});
  void onPortMessage({type:'START',jobId:'test',items:[{id:'1',prompt:'p'}]});await finished;
  assert.equal(sends,1);assert.equal(reads,3);assert.equal(events.filter(e=>e.type==='ITEM').length,0);
  assert.match(events.at(-1).error,/Rasm yuklash/);assert.doesNotMatch(events.at(-1).error,/blob:/);
});

test('a later unreadable image does not discard an already captured image or resubmit', async () => {
  let onConnect,onPortMessage,sends=0,snapshots=0,reads=0;const events=[];let finish;
  const finished=new Promise(resolve=>{finish=resolve;});
  const chrome={tabs:{query:async()=>[{id:1}],update:async()=>{},sendMessage:async(_id,msg)=>{
    if(msg.type==='FLOW_PING'||msg.type==='FLOW_ENSURE_PROJECT')return {ok:true};
    if(msg.type==='FLOW_SNAPSHOT_URLS')return {ok:true,urls:++snapshots===1?[]:['blob:https://labs.google/one','blob:https://labs.google/two'],generating:false};
    if(msg.type==='FLOW_SEND_TEXT'){sends++;return {ok:true};}
    if(msg.type==='FLOW_FETCH_IMAGE'){reads++;return msg.src.endsWith('one') ? {ok:true,base64:'cG5n',mimeType:'image/png'} : {ok:false};}
  }},storage:{local:{get:async()=>({settings:{}})}},runtime:{onConnect:{addListener(fn){onConnect=fn;}},onMessage:{addListener(){}}}};
  vm.runInNewContext(source,{chrome,console,URL,setTimeout:fn=>queueMicrotask(fn),clearTimeout,Date});
  onConnect({name:'nurauto',onMessage:{addListener(fn){onPortMessage=fn;}},postMessage(event){events.push(event);if(event.type==='DONE'||event.type==='ERROR')finish();}});
  void onPortMessage({type:'START',jobId:'test',items:[{id:'one',prompt:'a'},{id:'two',prompt:'b'}]});await finished;
  assert.equal(sends,1);assert.equal(reads,4);assert.deepEqual(events.filter(e=>e.type==='ITEM').map(e=>e.id),['one']);assert.equal(events.at(-1).type,'ERROR');
});

async function recoveryJob({ tabCount=1, tabUrl='https://labs.google/fx/tools/flow/project/example', senderUrl='https://nurautoklentga.vercel.app/dashboard/studio' }={}) {
 let onConnect,onMessage; const events=[]; const actions=[];let finish;
 const finished=new Promise(resolve=>{finish=resolve});
 const chrome={tabs:{query:async()=>Array.from({length:tabCount},(_,i)=>({id:i+1,url:tabUrl})),sendMessage:async(_id,msg)=>{
   actions.push(msg.type);
   if(msg.type==='FLOW_SNAPSHOT_URLS')return {ok:true,urls:['https://attacker.example/secret','blob:https://evil.example/image','blob:https://labs.google/private-old','blob:https://labs.google/private-current']};
   if(msg.type==='FLOW_FETCH_IMAGE')return {ok:true,base64:msg.src.endsWith('current')?'cG5n':'cG5nMg==',mimeType:'image/png'};
   throw new Error('must not send or create');
 }},runtime:{onConnect:{addListener(fn){onConnect=fn}},onMessage:{addListener(){}}}};
 vm.runInNewContext(source,{chrome,console,URL,Date,setTimeout,clearTimeout});
 const port={name:'nurauto',sender:{url:senderUrl},onMessage:{addListener(fn){onMessage=fn}},postMessage(event){events.push(event);if(['RECOVERY_DONE','RECOVERY_ERROR'].includes(event.type))finish();}};
 onConnect(port); const op=onMessage({type:'RECOVER_IMAGES',jobId:'recover-test'});
 await op;
 if(senderUrl==='https://nurautoklentga.vercel.app/dashboard/studio')await finished;
 return {events,actions};
}

test('read-only recovery scans one Flow tab without creating or resubmitting and keeps signed URLs private', async()=>{
 const {events,actions}=await recoveryJob();
 assert.deepEqual(actions,['FLOW_SNAPSHOT_URLS','FLOW_FETCH_IMAGE','FLOW_FETCH_IMAGE']);
 assert.equal(events.filter(e=>e.type==='RECOVERY_ITEM').length,2);
 assert.equal(events.at(-1).type,'RECOVERY_DONE');
 assert.doesNotMatch(JSON.stringify(events),/private-current|labs\.google/);
});
test('recovery refuses ambiguous tabs and untrusted calling sites', async()=>{
 const many=await recoveryJob({tabCount:2});assert.equal(many.events.at(-1).type,'RECOVERY_ERROR');assert.equal(many.actions.length,0);
 const otherTab=await recoveryJob({tabUrl:'https://labs.google/other'});assert.equal(otherTab.events.at(-1).type,'RECOVERY_ERROR');assert.equal(otherTab.actions.length,0);
 const other=await recoveryJob({senderUrl:'https://attacker.vercel.app/dashboard/studio'});assert.equal(other.actions.length,0);assert.equal(other.events.length,0);
});
