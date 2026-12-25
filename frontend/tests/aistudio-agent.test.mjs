import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../../extension/aistudio-agent.js', import.meta.url), 'utf8');

function setup({ landing = false, separateStyle = false, voiceAvailable = true } = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://aistudio.google.com/generate-speech', runScripts: 'outside-only' });
  const { window: w } = dom;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 100 });
  w.CSS = { escape: (s) => s };
  w.setTimeout = (fn) => { queueMicrotask(fn); return 1; };
  w.fetch = async () => ({ ok: true, blob: async () => ({ type: 'audio/wav', arrayBuffer: async () => new Uint8Array(3000).buffer }) });
  let listener, clicks = 0;
  w.chrome = { runtime: { onMessage: { addListener: (fn) => { listener = fn; } } } };
  const render = () => {
    w.document.body.innerHTML = `${separateStyle ? '<textarea placeholder="style instructions"></textarea>' : ''}<textarea placeholder="start writing text"></textarea><button id="speaker">Speaker 1 - Fola</button><button id="run" disabled>Run</button>`;
    const editor = w.document.querySelector('textarea[placeholder="start writing text"]');
    const run = w.document.querySelector('#run');
    editor.addEventListener('input', () => { run.disabled = !editor.value; });
    w.document.querySelector('#speaker').addEventListener('click', () => {
      if (!voiceAvailable) return;
      const option = w.document.createElement('div'); option.setAttribute('role', 'option'); option.textContent = 'Achird';
      option.addEventListener('click', () => { w.document.querySelector('#speaker').textContent = 'Speaker 1 - Achird'; option.remove(); });
      w.document.body.appendChild(option);
    });
    run.addEventListener('click', () => { clicks++; const audio = w.document.createElement('audio'); audio.src = 'blob:generated'; w.document.body.appendChild(audio); });
  };
  if (landing) {
    w.document.body.innerHTML = '<button id="create">Create new dialog</button>';
    w.document.querySelector('#create').addEventListener('click', render);
  } else render();
  w.eval(source);
  return {
    document: w.document,
    get clicks() { return clicks; },
    speak: (message) => new Promise((resolve) => listener({ type: 'AISTUDIO_SPEAK', ...message }, {}, resolve)),
  };
}

test('new landing page opens editor, enters only script and generates selected voice', async () => {
  const a = setup({ landing: true });
  const result = await a.speak({ text: 'A true story.', style: 'Speak in an expressive style', voice: 'Achird' });
  assert.equal(result.ok, true);
  assert.equal(a.document.querySelector('textarea').value, 'A true story.');
  assert.equal(a.document.querySelector('#speaker').textContent, 'Speaker 1 - Achird');
  assert.equal(a.clicks, 1);
});

test('separate style field receives style but script contains only spoken text', async () => {
  const a = setup({ separateStyle: true });
  const result = await a.speak({ text: 'A true story.', style: 'Speak clearly', voice: 'Achird' });
  assert.equal(result.ok, true);
  assert.equal(a.document.querySelector('[placeholder="style instructions"]').value, 'Speak clearly');
  assert.equal(a.document.querySelector('[placeholder="start writing text"]').value, 'A true story.');
});

test('refuses to generate with an unverified wrong voice', async () => {
  const a = setup({ voiceAvailable: false });
  const result = await a.speak({ text: 'A true story.', style: 'Speak clearly', voice: 'Achird' });
  assert.equal(result.ok, false);
  assert.match(result.error, /Achird/);
  assert.equal(a.clicks, 0);
});

function setupCatalog({ selected = 'Bodi', canSelect = true, canClose = true, hasTrigger = true, hasPanel = true, siblingClose = false, escapeCloses = false, symbolClose = false } = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://aistudio.google.com/generate-speech', runScripts: 'outside-only' });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 100 });
  w.CSS = { escape: s => s };
  w.setTimeout = fn => { queueMicrotask(fn); return 1; };
  w.fetch = async () => ({ ok: true, blob: async () => ({ type: 'audio/wav', arrayBuffer: async () => new Uint8Array(3000).buffer }) });
  let listener, clicks = 0;
  w.chrome = { runtime: { onMessage: { addListener: fn => { listener = fn; } } } };
  w.document.body.innerHTML = '<textarea placeholder="start writing text"></textarea><button id="speaker">Speaker 1 - Fola</button><button id="run" disabled>Run</button>';
  const run = w.document.querySelector('#run');
  w.document.querySelector('textarea').addEventListener('input', e => { run.disabled = !e.target.value; });
  if (!hasTrigger) w.document.querySelector('#speaker').textContent = 'Voice';
  w.document.querySelector('#speaker').addEventListener('click', () => {
    if (!hasPanel) return;
    const panel = w.document.createElement('aside');
    panel.innerHTML = `<h2>Speaker settings</h2><button aria-label="Close">×</button><div><span>Current voice</span><span id="current">${selected}</span></div><input placeholder="Search 2,000+ voices"><section><div id="result"><span>Bodi</span><span>Quiet and intimate · Low pitch</span></div></section>`;
    let wrapper = panel;
    if (siblingClose) {
      wrapper = w.document.createElement('aside');
      const close = panel.querySelector('button'); close.remove();
      if (symbolClose) close.removeAttribute('aria-label');
      wrapper.append(close, panel);
      if (canClose) close.addEventListener('click', () => wrapper.remove());
    } else if (canClose) panel.querySelector('button').addEventListener('click', () => wrapper.remove());
    if (escapeCloses) w.document.body.addEventListener('keydown', e => { if (e.key === 'Escape') wrapper.remove(); });
    if (canSelect) panel.querySelector('#result').addEventListener('click', () => { panel.querySelector('#current').textContent = 'Bodi'; });
    w.document.body.appendChild(wrapper);
  });
  run.addEventListener('click', () => { clicks++; const audio = w.document.createElement('audio'); audio.src = 'blob:generated'; w.document.body.appendChild(audio); });
  w.eval(source);
  return { document: w.document, get clicks() { return clicks; }, speak: message => new Promise(resolve => listener({ type: 'AISTUDIO_SPEAK', ...message }, {}, resolve)) };
}

test('new voice catalog verifies already selected Bodi and closes the panel before Run', async () => {
  const a = setupCatalog();
  const result = await a.speak({ text: 'A true story.', voice: 'Bodi' });
  assert.equal(result.ok, true);
  assert.equal(a.clicks, 1);
  assert.equal(a.document.querySelector('aside'), null);
  assert.equal(a.document.querySelector('textarea').value, 'A true story.');
});

test('new voice catalog searches for Bodi and confirms the actual current voice', async () => {
  const a = setupCatalog({ selected: 'Lumi' });
  const result = await a.speak({ text: 'A true story.', voice: 'Bodi' });
  assert.equal(result.ok, true);
  assert.equal(a.clicks, 1);
});

test('Bodi search hits alone or an unclosed panel do not authorize speech', async () => {
  for (const opts of [{ selected: 'Lumi', canSelect: false }, { selected: 'Bodi', canClose: false }]) {
    const a = setupCatalog(opts);
    const result = await a.speak({ text: 'A true story.', voice: 'Bodi' });
    assert.equal(result.ok, false);
    assert.match(result.error, /Bodi/);
    assert.equal(a.clicks, 0);
  }
});


test('Bodi diagnostics identify the failure stage without leaking speech text', async () => {
  const cases = [
    [{ hasTrigger: false }, 'BODI-TRIGGER'],
    [{ hasPanel: false }, 'BODI-PANEL'],
    [{ selected: 'Lumi', canSelect: false }, 'BODI-CURRENT'],
    [{ canClose: false }, 'BODI-CLOSE'],
  ];
  for (const [opts, code] of cases) {
    const a = setupCatalog(opts);
    const result = await a.speak({ text: 'A confidential narration.', voice: 'Bodi' });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes(code));
    assert.ok(!result.error.includes('confidential'));
    assert.equal(a.clicks, 0);
  }
});


test('Bodi closes a sibling header control without weakening selection verification', async () => {
  const a = setupCatalog({ siblingClose:true });
  const result = await a.speak({text:'A true story.',voice:'Bodi'});
  assert.equal(result.ok,true); assert.equal(a.clicks,1);
  const wrong = setupCatalog({siblingClose:true,selected:'Lumi',canSelect:false});
  const failed = await wrong.speak({text:'A true story.',voice:'Bodi'});
  assert.equal(failed.ok,false); assert.match(failed.error,/BODI-CURRENT/); assert.equal(wrong.clicks,0);
});

test('Bodi retries with Escape if a close button does not close the panel', async () => {
  const a = setupCatalog({canClose:false,escapeCloses:true});
  const result=await a.speak({text:'A true story.',voice:'Bodi'});
  assert.equal(result.ok,true); assert.equal(a.clicks,1);
});


test('Bodi can close an unlabeled unique icon beside the settings heading', async () => {
  const a=setupCatalog({siblingClose:true,symbolClose:true});
  const result=await a.speak({text:'A true story.',voice:'Bodi'});
  assert.equal(result.ok,true); assert.equal(a.clicks,1);
});

test('new AI Studio layout with div card and Run Ctrl button opens editor and generates audio', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div role="button" class="card">Create new dialog</div></body></html>', { url: 'https://aistudio.google.com/generate-speech', runScripts: 'outside-only' });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 100 });
  w.CSS = { escape: s => s };
  w.setTimeout = fn => { queueMicrotask(fn); return 1; };
  w.fetch = async () => ({ ok: true, blob: async () => ({ type: 'audio/wav', arrayBuffer: async () => new Uint8Array(3000).buffer }) });
  let listener, clicks = 0;
  w.chrome = { runtime: { onMessage: { addListener: fn => { listener = fn; } } } };
  
  w.document.querySelector('.card').addEventListener('click', () => {
    w.document.body.innerHTML = '<div contenteditable="true" role="textbox"></div><button id="speaker">Speaker 1 - Fola</button><button id="run" disabled>Run Ctrl ↵</button>';
    const editor = w.document.querySelector('[role="textbox"]');
    const run = w.document.querySelector('#run');
    editor.addEventListener('input', () => { run.disabled = !editor.textContent; });
    run.addEventListener('click', () => { clicks++; const audio = w.document.createElement('audio'); audio.src = 'blob:generated'; w.document.body.appendChild(audio); });
  });

  const source = readFileSync(new URL('../../extension/aistudio-agent.js', import.meta.url), 'utf8');
  w.eval(source);

  const result = await new Promise(resolve => listener({ type: 'AISTUDIO_SPEAK', text: 'A new speech story.', voice: '' }, {}, resolve));
  assert.equal(result.ok, true);
  assert.equal(clicks, 1);
});
