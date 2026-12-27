/**
 * NurAuto — Google AI Studio "Generate speech" agenti (v1.20.0).
 *
 * aistudio.google.com/generate-speech sahifasida ishlaydi.
 * Yangi UI: avval "Create new dialog" bosadi, keyin ovoz va matnni sozlaydi.
 */
(() => {
  'use strict';
  if (window.__nuraiStudioAgent) return;
  window.__nuraiStudioAgent = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 4 && r.height > 4 && st.visibility !== 'hidden' && st.display !== 'none';
  };
  const label = (el) => `${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''} ${el.getAttribute('title') || ''} ${el.textContent || ''}`.toLowerCase().replace(/\s+/g, ' ').trim();

  const STYLE_WORDS = ['style instruction', 'style', 'instructions', 'tone', 'uslub'];
  const TEXT_WORDS = ['text', 'script', 'start writing', 'type', 'enter', 'matn', 'speech'];
  const RUN_WORDS = ['run', 'generate', 'ishga', 'yarat'];

  function editors() {
    const list = [...document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]')].filter(visible);
    return list.filter((el) => !el.closest('[role="dialog"]') && !/search.*voice/i.test(label(el)));
  }

  function findFields() {
    const eds = editors();
    const context = (el) => {
      let s = label(el);
      const wrap = el.closest('section, mat-form-field, .mat-mdc-form-field, div');
      const prev = wrap?.previousElementSibling;
      if (prev) s += ' ' + label(prev);
      return s;
    };
    let style = eds.length > 1 ? eds.find((el) => STYLE_WORDS.some((w) => context(el).includes(w))) : undefined;
    const rest = eds.filter((el) => el !== style);
    const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
    const textCandidates = rest.filter((el) => TEXT_WORDS.some((w) => context(el).includes(w)));
    const text = (textCandidates.length ? textCandidates : rest).sort((a, b) => area(b) - area(a))[0] || null;
    if (!text && style) { return { style: null, text: style }; }
    return { style: style || null, text };
  }

  function setValue(el, value) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      if (typeof document.execCommand === 'function') {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, value);
      }
      if ((el.textContent || '').trim() !== value.trim()) {
        el.textContent = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
      }
    }
    el.blur();
  }

  const VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat', 'Bodi'];

  async function selectVoice(name) {
    if (!name) return true;
    const current = [...document.querySelectorAll('button, [role="combobox"], [role="listbox"]')].filter(visible)
      .filter((el) => VOICES.some((v) => new RegExp(`\\b${v}\\b`).test(el.textContent || '')) && (el.textContent || '').length < 120);
    if (current.some((el) => new RegExp(`\\b${name}\\b`).test(el.textContent || ''))) return true;
    
    const trigger = [...document.querySelectorAll('button, [role="combobox"]')].filter(visible)
      .find((el) => /speaker/i.test(label(el)) || /voice/i.test(label(el)));
    if (!trigger) return false;
    trigger.click();
    await sleep(800);
    
    for (let i = 0; i < 20; i++) {
      await sleep(250);
      const option = [...document.querySelectorAll('[role="option"], li, button')].filter(visible)
        .find((el) => new RegExp(`\\b${name}\\b`).test(el.textContent || ''));
      if (option) { option.click(); await sleep(500); return true; }
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return false;
  }

  function runButton(includeDisabled = false) {
    const buttons = [...document.querySelectorAll('button, [role="button"]')].filter(visible).filter((b) => includeDisabled || (!b.disabled && b.getAttribute('aria-disabled') !== 'true'));
    const exact = buttons.find((b) => /^(run|generate)(\s+ctrl|\b)/i.test((b.textContent || '').trim()) || /^(run|generate)\b/i.test(b.getAttribute('aria-label') || ''));
    return exact || buttons.find((b) => RUN_WORDS.some((w) => label(b).startsWith(w))) || null;
  }

  function audioSources() {
    const out = [];
    for (const a of document.querySelectorAll('audio, audio source')) {
      const src = a.currentSrc || a.src || a.getAttribute('src');
      if (src && src.length > 10) out.push(src);
    }
    for (const a of document.querySelectorAll('a[download], a[href^="blob:"], a[href^="data:audio"]')) {
      const href = a.getAttribute('href');
      if (href && (href.startsWith('blob:') || href.startsWith('data:audio'))) out.push(href);
    }
    return [...new Set(out)];
  }

  function hasAudioPlayer() {
    const audio = document.querySelector('audio');
    if (audio && audio.duration > 0) return true;
    const player = document.querySelector('[class*="player"], [class*="audio"], [aria-label*="play"]');
    return !!player;
  }

  function errorText() {
    const nodes = [...document.querySelectorAll('[role="alert"], .error, .warning')].filter(visible);
    const text = nodes.map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
    return /quota|rate limit|limit|exceed|failed|error|try again/i.test(text) ? text.slice(0, 300) : '';
  }

  async function readAudio(src) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`audio HTTP ${res.status}`);
    const blob = await res.blob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { base64: btoa(bin), mimeType: blob.type || 'audio/wav', size: buf.length };
  }

  function diagnostics() {
    const eds = editors().map((e) => `${e.tagName.toLowerCase()}[${label(e).slice(0, 40)}]`);
    const btns = [...document.querySelectorAll('button')].filter(visible).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 24)).filter(Boolean).slice(0, 15);
    return `url=${location.pathname} editors=${eds.join(' | ')} buttons=${btns.join(' | ')} audio=${audioSources().length}`;
  }

  async function clickCreateDialog() {
    const re = /create\s*new\s*dialog|create\s*dialog/i;
    const candidates = [...document.querySelectorAll('button, [role="button"], a, div')].filter(visible);
    for (const el of candidates) {
      const text = (el.textContent || '').trim();
      if (re.test(text) && text.length < 50) {
        el.click();
        return true;
      }
    }
    return false;
  }

  async function waitForPage(timeoutMs) {
    const end = Date.now() + timeoutMs;
    let clickedDialog = false;
    while (Date.now() < end) {
      if (/accounts\.google\.com/.test(location.host)) return 'login';
      
      const fields = findFields();
      const run = runButton(true);
      if (fields.text && run) return 'ok';
      
      if (!clickedDialog && !fields.text) {
        clickedDialog = await clickCreateDialog();
        if (clickedDialog) await sleep(1500);
      }
      await sleep(500);
    }
    return 'timeout';
  }

  async function speak({ text, style, voice, timeoutMs = 300000 }) {
    const ready = await waitForPage(45000);
    if (ready === 'login') return { ok: false, error: 'AI Studio\u2019ga Google hisobingiz bilan kiring, keyin qayta bosing.' };
    if (ready !== 'ok') return { ok: false, error: `AI Studio “Generate speech” sahifasi topilmadi. ${diagnostics()}` };
    
    const voiceOk = await selectVoice(voice);
    if (!voiceOk) return { ok: false, error: `AI Studio\u2019da ${voice} ovozini tanlab bo\u2018lmadi.` };
    
    const { style: styleField, text: textField } = findFields();
    if (!textField) return { ok: false, error: `Matn maydoni topilmadi. ${diagnostics()}` };
    if (styleField && style) setValue(styleField, style);
    setValue(textField, text);
    await sleep(700);
    
    const before = new Set(audioSources());
    let btn = runButton();
    for (let i = 0; !btn && i < 20; i++) { await sleep(250); btn = runButton(); }
    if (!btn) return { ok: false, error: 'AI Studio\u2019da Run tugmasi faollashmadi.' };
    btn.click();
    
    const end = Date.now() + timeoutMs;
    let lastCheck = 0;
    while (Date.now() < end) {
      await sleep(2000);
      const err = errorText();
      if (err) return { ok: false, error: `AI Studio xatosi: ${err}`, quota: /quota|rate|limit|exceed/i.test(err) };
      
      const sources = audioSources();
      const fresh = sources.filter((s) => !before.has(s));
      if (fresh.length) {
        await sleep(1000);
        try {
          const audio = await readAudio(fresh[fresh.length - 1]);
          if (audio.size > 2000) {
            return { ok: true, ...audio, voiceSelected: voiceOk };
          }
        } catch (e) {
          console.warn('[NurAuto] Audio read failed:', e);
        }
      }
      
      if (hasAudioPlayer() && sources.length > 0 && Date.now() - lastCheck > 5000) {
        lastCheck = Date.now();
        try {
          const audio = await readAudio(sources[sources.length - 1]);
          if (audio.size > 2000) {
            return { ok: true, ...audio, voiceSelected: voiceOk };
          }
        } catch (e) {}
      }
    }
    return { ok: false, error: `AI Studio ovozni ${Math.round(timeoutMs / 1000)} soniyada bermadi.` };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    if (msg?.type === 'AISTUDIO_PING') { respond({ ok: true, href: location.href }); return false; }
    if (msg?.type === 'AISTUDIO_DIAG') { respond({ ok: true, diag: diagnostics() }); return false; }
    if (msg?.type === 'AISTUDIO_SPEAK') {
      speak(msg).then(respond, (e) => respond({ ok: false, error: e?.message || String(e) }));
      return true;
    }
    return false;
  });
  console.log('[NurAuto] AI Studio agent ulandi (v1.20.0)');
})();
