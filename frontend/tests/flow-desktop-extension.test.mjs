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
