import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/extension/nurauto-flow.user.js', import.meta.url), 'utf8');
const editing = source.slice(source.indexOf('  function promptValue('), source.indexOf('  function getGeneratedImageUrls()'));
const sending = source.slice(source.indexOf('  async function sendTextToFlowChat('), source.indexOf('\n  let busy = false;'));

function harness({ disappear = false, submit = true, submitClears = true } = {}) {
  let input;
  const state = { clicks: 0, enters: 0, edits: 0 };
  const button = { innerText: 'send', textContent: 'send', getAttribute: () => null };
  const parent = { parentElement: null, querySelectorAll: () => submit ? [button] : [] };
  input = {
    isContentEditable: true, textContent: '', innerText: '', parentElement: parent,
    getAttribute: (name) => name === 'contenteditable' ? 'true' : null,
    focus() {},
    dispatchEvent(event) { if (event.type === 'keydown') state.enters++; },
  };
  const context = vm.createContext({
    window: { getSelection: () => ({ removeAllRanges() {}, addRange() {} }) },
    document: {
      createRange: () => ({ selectNodeContents() {} }),
      execCommand(_command, _ui, text) { state.edits++; input.textContent = input.innerText = text; return true; },
    },
    isVisible: () => true,
    isFlowGenerating: () => false,
    findPromptInput: () => input,
    humanClick: () => { state.clicks++; if (submitClears) input.textContent = input.innerText = ''; },
    sleep: async (ms) => { if (ms === 650 && disappear) input.textContent = input.innerText = ''; },
    KeyboardEvent: class { constructor(type) { this.type = type; } },
    InputEvent: class {}, Event: class {}, HTMLTextAreaElement: class {}, HTMLInputElement: class {},
  });
  vm.runInContext(`${editing}\n${sending}\nthis.send = sendTextToFlowChat; this.findButton = findSubmitButton`, context);
  return { state, context, input };
}

test('long prompt is inserted and submitted once after it survives editor updates', async () => {
  const { state, context } = harness();
  const result = await context.send('A long prompt.\n' + 'details '.repeat(500));
  assert.equal(result.ok, true);
  assert.equal(state.edits, 1);
  assert.equal(state.clicks, 1);
});

test('prompt disappearing during editor update is not submitted', async () => {
  const { state, context } = harness({ disappear: true });
  const result = await context.send('The real prompt');
  assert.equal(result.ok, false);
  assert.match(result.error, /promptni saqlamadi/);
  assert.equal(state.edits, 2);
  assert.equal(state.clicks, 0);
  assert.equal(state.enters, 0);
});

test('unchanged prompt after submit reports failure rather than success', async () => {
  const { state, context } = harness({ submitClears: false });
  const result = await context.send('Prompt');
  assert.equal(result.ok, false);
  assert.match(result.error, /tasdiqlamadi/);
  assert.equal(state.clicks, 1);
});

test('no identified submit button uses Enter once and reports unconfirmed send', async () => {
  const { state, context } = harness({ submit: false });
  const result = await context.send('Prompt');
  assert.equal(result.ok, false);
  assert.equal(state.enters, 1);
  assert.equal(state.clicks, 0);
});

const monitoring = source.slice(source.indexOf('  let busy = false;'), source.indexOf('\n  setInterval(processActiveJob'));
function monitor(job) {
  const calls = { messages: [], sends: [], banners: [] };
  const context = vm.createContext({
    getStore: () => job,
    setStore: (_key, value) => { job = value; },
    JOB_KEY: 'job', getGeneratedImageUrls: () => [], findPromptInput: () => ({}),
    findNewProjectButton: () => null, isFlowGenerating: () => false,
    showFloatingBanner: (text) => calls.banners.push(text),
    emitToStudio: (message) => calls.messages.push(message),
    sendTextToFlowChat: async (text) => { calls.sends.push(text); return { ok: true }; },
    sleep: async () => {}, console,
  });
  vm.runInContext(`${monitoring}\nthis.run = processActiveJob;`, context);
  return { calls, context };
}

test('no continue is sent before six new images', async () => {
  const now = Date.now();
  const { calls, context } = monitor({ id: 'a', items: [{id:'1'}], createdAt: now, stage: 'monitoring_batches', capturedCount: 0, lastSentAt: now - 20000, lastNewImageAt: now });
  await context.run();
  assert.equal(calls.sends.length, 0);
  assert.match(calls.banners.at(-1), /kutilmoqda/);
});

test('stalled job emits an error instead of claiming success or spending credits', async () => {
  const now = Date.now();
  const { calls, context } = monitor({ id: 'a', items: [{id:'1'}], createdAt: now, stage: 'monitoring_batches', capturedCount: 0, lastSentAt: now - 200000, lastNewImageAt: now - 200000 });
  await context.run();
  assert.equal(calls.sends.length, 0);
  assert.equal(calls.messages[0].type, 'ERROR');
});

test('continue is sent once after six captured images', async () => {
  const now = Date.now();
  const { calls, context } = monitor({ id: 'a', items: Array.from({length: 7}, (_, i) => ({ id: String(i) })), createdAt: now, stage: 'monitoring_batches', capturedCount: 6, lastSentAt: now - 20000, lastNewImageAt: now, batchesSent: 1 });
  await context.run();
  assert.equal(calls.sends.join(','), 'continue');
  await context.run();
  assert.equal(calls.sends.length, 1);
});
