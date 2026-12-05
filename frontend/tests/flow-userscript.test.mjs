import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/extension/nurauto-flow.user.js', import.meta.url), 'utf8');
const editing = source.slice(source.indexOf('  function promptValue('), source.indexOf('  function getGeneratedImageUrls()'));
const sending = source.slice(source.indexOf('  async function sendTextToFlowChat('), source.indexOf('\n  let busy = false;'));

function harness({ disappear = false, submit = true, submitClears = true, echoAfterInsert = false, initialMessages = [], renderEditor = null } = {}) {
  let input;
  const state = { clicks: 0, enters: 0, edits: 0, messages: [...initialMessages] };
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
      body: {},
      createRange: () => ({ selectNodeContents() {} }),
      createTreeWalker() {
        let index = 0;
        return {
          nextNode() { this.currentNode = state.messages[index++] ?? null; return !!this.currentNode; },
        };
      },
      execCommand(_command, _ui, text) {
        state.edits++;
        input.textContent = input.innerText = renderEditor ? renderEditor(text) : text;
        if (echoAfterInsert) { state.messages.push({ nodeValue: text, parentElement: { closest: () => null } }); input.textContent = input.innerText = ''; }
        return true;
      },
    },
    isVisible: () => true,
    isFlowGenerating: () => false,
    findPromptInput: () => input,
    humanClick: () => { state.clicks++; if (submitClears) { state.messages.push({ nodeValue: input.textContent, parentElement: { closest: () => null } }); input.textContent = input.innerText = ''; } },
    sleep: async (ms) => { if (ms === 650 && disappear) input.textContent = input.innerText = ''; },
    NodeFilter: { SHOW_TEXT: 4 },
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
  assert.match(result.error, /to‘liq tasdiqlamadi/);
  assert.equal(state.edits, 2);
  assert.equal(state.clicks, 0);
  assert.equal(state.enters, 0);
});

test('unchanged prompt after submit reports failure rather than success', async () => {
  const { state, context } = harness({ submitClears: false });
  const result = await context.send('Prompt');
  assert.equal(result.ok, false);
  assert.match(result.error, /tasdiqlab bo‘lmadi/);
  assert.equal(state.clicks, 1);
});

test('no identified submit button uses Enter once and reports unconfirmed send', async () => {
  const { state, context } = harness({ submit: false });
  const result = await context.send('Prompt');
  assert.equal(result.ok, false);
  assert.equal(state.enters, 1);
  assert.equal(state.clicks, 0);
});

test('Flow mobile may remove line breaks but retain every prompt character', async () => {
  const { state, context } = harness({ renderEditor: (text) => text.replace(/\n/g, '') });
  const result = await context.send('#01 Scene one\n#02 Scene two\n#03 Scene three');
  assert.equal(result.ok, true);
  assert.equal(state.clicks, 1);
  assert.equal(state.edits, 1);
});

test('new message appearing during insertion is not submitted again', async () => {
  const { state, context } = harness({ echoAfterInsert: true });
  const result = await context.send('Long prompt that appears in the conversation');
  assert.equal(result.ok, true);
  assert.equal(state.edits, 1);
  assert.equal(state.clicks, 0);
});

test('a previous identical message is not mistaken for a new submission', async () => {
  const previous = { nodeValue: 'Prompt', parentElement: { closest: () => null } };
  const { state, context } = harness({ disappear: true, initialMessages: [previous] });
  const result = await context.send('Prompt');
  assert.equal(result.ok, false);
  assert.equal(state.clicks, 0);
});

test('truncated prompt is not accepted as complete', async () => {
  const { state, context } = harness({ renderEditor: (text) => text.slice(0, -8) });
  const result = await context.send('Prompt must not be truncated');
  assert.equal(result.ok, false);
  assert.equal(state.clicks, 0);
});

const monitoring = source.slice(source.indexOf('  let busy = false;'), source.indexOf('\n  setInterval(processActiveJob'));
function monitor(job, urls = [], fetchMedia = async () => ({ base64: 'YQ==', mimeType: 'image/png' })) {
  const calls = { messages: [], sends: [], banners: [] };
  const context = vm.createContext({
    getStore: () => job,
    setStore: (_key, value) => { job = value; },
    JOB_KEY: 'job', getGeneratedImageUrls: () => urls, fetchAsBase64: fetchMedia, findPromptInput: () => ({}),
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


test('failed first image is retried without assigning later images to the wrong prompt', async () => {
  const now = Date.now();
  const { calls, context } = monitor({ id: 'a', items: [{ id: '1' }, { id: '2' }], stage: 'monitoring_batches', createdAt: now, lastSentAt: now, lastNewImageAt: now }, ['first', 'second'], async (src) => {
    if (src === 'first') throw new Error('failed');
    return { base64: 'YQ==', mimeType: 'image/png' };
  });
  await context.run();
  assert.equal(calls.messages.filter((message) => message.type === 'ITEM').length, 0);
});

test('extra Flow images do not get assigned repeatedly to the last prompt', async () => {
  const now = Date.now();
  const { calls, context } = monitor({ id: 'a', items: [{ id: '1' }], stage: 'monitoring_batches', createdAt: now, lastSentAt: now, lastNewImageAt: now }, ['first', 'extra']);
  await context.run();
  assert.equal(calls.messages.filter((message) => message.type === 'ITEM').length, 1);
  assert.equal(calls.messages.find((message) => message.type === 'ITEM').id, '1');
});
