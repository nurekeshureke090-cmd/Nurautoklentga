/**
 * NurAuto — Google AI Studio "Generate speech" agenti (v1.9.0).
 *
 * aistudio.google.com/generate-speech sahifasida ishlaydi, xuddi Flow agentidek:
 * uslub (style instructions) va matnni yozadi, ovozni tanlaydi, "Run" bosadi,
 * tayyor audioni o'qib NurAuto saytiga qaytaradi. API kaliti kerak emas —
 * foydalanuvchining Chrome'dagi Google hisobi va AI Studio bepul limiti ishlatiladi.
 *
 * AI Studio sinflari obfuscated bo'lishi mumkin, shuning uchun elementlar matn,
 * aria-label va placeholder bo'yicha bir nechta usulda qidiriladi.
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

  const STYLE_WORDS = ['style instruction', 'style', 'instructions', 'tone', 'инструкц', 'стил', 'uslub'];
  const TEXT_WORDS = ['text', 'script', 'start writing', 'type', 'enter', 'текст', 'matn', 'say'];
  const RUN_WORDS = ['run', 'generate', 'запуст', 'выполн', 'сгенер', 'ishga', 'yarat'];

  function editors() {
    const list = [...document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]')].filter(visible);
    return list.filter((el) => !el.closest('[role="dialog"]') && !/search.*voice/i.test(label(el)));
  }

  /** Style field = editor whose label/placeholder or nearby heading mentions style; text field = the biggest other one. */
  function findFields() {
    const eds = editors();
    const context = (el) => {
      let s = label(el);
      const wrap = el.closest('section, mat-form-field, .mat-mdc-form-field, div');
      const prev = wrap?.previousElementSibling;
      if (prev) s += ' ' + label(prev);
      const lab = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lab) s += ' ' + label(lab);
      return s;
    };
    // A lone speech editor can be surrounded by a Style menu; it is not a style field.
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
        const InputEv = typeof InputEvent === 'function' ? InputEvent : Event;
        el.dispatchEvent(new InputEv('input', { bubbles: true, data: value }));
      }
    }
    el.blur();
  }

  const VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'];

  /** Single-speaker mode if a toggle exists (multi-speaker would need speaker names). */
  async function ensureSingleSpeaker() {
    const opt = [...document.querySelectorAll('button, [role="radio"], [role="tab"], mat-radio-button, label')].filter(visible)
      .find((el) => /single[- ]speaker|один (диктор|голос)|одного/i.test(el.textContent || ''));
    if (opt && opt.getAttribute('aria-checked') !== 'true' && opt.getAttribute('aria-selected') !== 'true') { opt.click(); await sleep(600); }
  }

  // New catalog: verify Bodi using the explicit "Current voice" field, never a search hit.
  function voicePanel() {
    const input = [...document.querySelectorAll('input')].filter(visible)
      .find(el => /search.*voices/i.test(el.getAttribute('placeholder') || el.getAttribute('aria-label') || ''));
    if (!input) return null;
    let panel = input.parentElement;
    while (panel && panel !== document.body) {
      if (/speaker settings/i.test(panel.textContent || '') && /current voice/i.test(panel.textContent || '')) return { panel, input };
      panel = panel.parentElement;
    }
    return null;
  }
  function panelHasCurrentVoice(panel, name) {
    const fields = [...panel.querySelectorAll('*')].filter(visible).filter(el =>
      (el.textContent || '').trim().toLowerCase() === 'current voice' && ![...el.children].some(child => (child.textContent || '').trim()));
    return fields.some(field => {
      let node = field.parentElement;
      for (let i = 0; node && node !== panel && i < 4; i++, node = node.parentElement) {
        const value = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (value.length < 120 && value.toLowerCase().replace(/\s+/g, '') === `currentvoice${name.toLowerCase().replace(/\s+/g, '')}`) return true;
      }
      return false;
    });
  }
  async function closeVoicePanel(panel) {
    // The heading and close control can be siblings of the search/content wrapper.
    // Search only nearby ancestors that still contain this panel, never the whole page.
    let scope = panel, close = null;
    for (let level = 0; scope && scope !== document.body && level < 4 && !close; level++, scope = scope.parentElement) {
      close = [...scope.querySelectorAll('button, [role="button"]')].filter(visible).find(el => {
        const labels = [el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent];
        return labels.some(value => /^(close|close speaker settings|close panel|закрыть)$/i.test((value || '').trim()));
      });
    }
    if (!close) {
      // Some catalog versions expose a bare × icon without an accessible label.
      // Only use a unique icon adjacent to the Speaker settings heading.
      const heading = [...panel.querySelectorAll('*')].filter(visible).find(el =>
        (el.textContent || '').trim().toLowerCase() === 'speaker settings' && !el.children.length);
      let header = heading?.parentElement;
      for (let level = 0; header && header !== document.body && level < 2 && !close; level++, header = header.parentElement) {
        const icons = [...header.querySelectorAll('button, [role="button"]')].filter(visible).filter(el =>
          /^[×✕✖]$/.test((el.textContent || '').trim()));
        if (icons.length === 1) close = icons[0];
      }
    }
    if (close) close.click();
    for (let i = 0; i < 8 && voicePanel(); i++) await sleep(250);
    if (voicePanel()) {
      // Dispatch on the focused element so frameworks listening on the overlay receive it.
      (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      for (let i = 0; i < 8 && voicePanel(); i++) await sleep(250);
    }
    // Do not generate while any recognizable speaker panel remains visible.
    return !voicePanel();
  }
  // Fixed diagnostic codes only; never include speech text, page content or account data.
  let bodiFailure = '';
  async function selectBodi() {
    bodiFailure = '';
    let found = voicePanel();
    if (!found) {
      const trigger = [...document.querySelectorAll('button, [role="combobox"], mat-select')].filter(visible)
        .find(el => /\bspeaker\s*\d+\s*[-–]/i.test(label(el)));
      if (!trigger) { bodiFailure = 'BODI-TRIGGER'; return false; }
      trigger.click();
      for (let i = 0; i < 20 && !(found = voicePanel()); i++) await sleep(250);
    }
    if (!found) { bodiFailure = 'BODI-PANEL'; return false; }
    const { panel, input } = found;
    if (!panelHasCurrentVoice(panel, 'Bodi')) {
      setValue(input, 'Bodi');
      for (let i = 0; i < 20 && !panelHasCurrentVoice(panel, 'Bodi'); i++) {
        await sleep(250);
        const name = [...panel.querySelectorAll('*')].filter(visible).find(el =>
          (el.textContent || '').trim() === 'Bodi' && !el.children.length &&
          !/current voice/i.test(el.parentElement?.textContent || ''));
        if (name) { name.click(); await sleep(500); break; }
      }
    }
    const verified = panelHasCurrentVoice(panel, 'Bodi');
    const closed = await closeVoicePanel(panel);
    if (!verified) bodiFailure = 'BODI-CURRENT';
    else if (!closed) bodiFailure = 'BODI-CLOSE';
    return verified && closed;
  }

  /** Open the voice dropdown (the control currently showing a voice name) and pick `name`. */
  async function selectVoice(name) {
    if (name === 'Bodi') return selectBodi();
    if (!name) return true;
    const current = [...document.querySelectorAll('mat-select, [role="combobox"], [role="listbox"], button, .mat-mdc-select')].filter(visible)
      .filter((el) => VOICES.some((v) => new RegExp(`\\b${v}\\b`).test(el.textContent || '')) && (el.textContent || '').length < 120);
    if (current.some((el) => new RegExp(`\\b${name}\\b`).test(el.textContent || ''))) return true;
    const trigger = current[0] || [...document.querySelectorAll('button, [role="combobox"]')].filter(visible)
      .find((el) => /\bspeaker\s*\d+\s*[-–]/i.test(label(el)));
    if (!trigger) return false;
    trigger.click();
    for (let i = 0; i < 20; i++) {
      await sleep(250);
      const option = [...document.querySelectorAll('mat-option, [role="option"], .mat-mdc-option, li')].filter(visible)
        .find((el) => new RegExp(`\\b${name}\\b`).test(el.textContent || ''));
      if (option) { option.click(); await sleep(500); return true; }
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return false;
  }

  function runButton(includeDisabled = false) {
    const buttons = [...document.querySelectorAll('button, [role="button"]')].filter(visible).filter((b) => includeDisabled || (!b.disabled && b.getAttribute('aria-disabled') !== 'true'));
    const exact = buttons.find((b) => /^(run|запустить|выполнить)(\s+ctrl|\b)/i.test((b.textContent || '').trim()) || /^(run|запустить)\b/i.test(b.getAttribute('aria-label') || ''));
    return exact || buttons.find((b) => RUN_WORDS.some((w) => label(b).startsWith(w))) || null;
  }

  function audioSources() {
    const out = [];
    for (const a of document.querySelectorAll('audio, audio source')) {
      const src = a.currentSrc || a.src || a.getAttribute('src');
      if (src) out.push(src);
    }
    for (const a of document.querySelectorAll('a[download], a[href^="blob:"], a[href^="data:audio"]')) {
      const href = a.getAttribute('href');
      if (href && (href.startsWith('blob:') || href.startsWith('data:audio'))) out.push(href);
    }
    return [...new Set(out)];
  }

  function errorText() {
    const nodes = [...document.querySelectorAll('[role="alert"], mat-snack-bar-container, .error, .mat-mdc-snack-bar-label, ms-callout, .warning')].filter(visible);
    const text = nodes.map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
    return /quota|rate limit|limit|exceed|failed|error|try again|ошиб|лимит|не удалось/i.test(text) ? text.slice(0, 300) : '';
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
    const btns = [...document.querySelectorAll('button')].filter(visible).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 24)).filter(Boolean).slice(0, 25);
    return `url=${location.pathname} editors=${eds.join(' | ')} buttons=${btns.join(' | ')} audio=${audioSources().length}`;
  }

  async function waitForPage(timeoutMs) {
    const end = Date.now() + timeoutMs;
    let openedDialog = false;
    while (Date.now() < end) {
      if (/accounts\.google\.com/.test(location.host)) return 'login';
      // The new UI disables Run until text is entered.
      if (findFields().text && runButton(true)) return 'ok';
      if (!openedDialog) {
        const re = /create.*new.*dialog|create.*dialog|create.*new.*voice/i;
        const create =
          [...document.querySelectorAll('button, [role="button"], mat-card, .card, a')].filter(visible)
            .find((el) => re.test((el.textContent || '').trim())) ||
          [...document.querySelectorAll('div')].filter(visible)
            .filter((el) => re.test((el.textContent || '').trim()))
            .pop();
        if (create) { openedDialog = true; create.click(); }
      }
      await sleep(500);
    }
    return 'timeout';
  }

  async function speak({ text, style, voice, timeoutMs = 180000 }) {
    const ready = await waitForPage(30000);
    if (ready === 'login') return { ok: false, error: 'AI Studio’ga Google hisobingiz bilan kiring, keyin qayta bosing.' };
    if (ready !== 'ok') return { ok: false, error: `AI Studio “Generate speech” sahifasi topilmadi. ${diagnostics()}` };
    await ensureSingleSpeaker();
    const voiceOk = await selectVoice(voice);
    if (!voiceOk) return { ok: false, error: `AI Studio’da ${voice} ovozini tasdiqlab bo‘lmadi. ${voice === 'Bodi' ? `Tekshiruv kodi: ${bodiFailure || 'BODI-UNKNOWN'}. ` : ''}Boshqa ovoz avtomatik ishlatilmadi.` };
    const { style: styleField, text: textField } = findFields();
    if (!textField) return { ok: false, error: `Matn maydoni topilmadi. ${diagnostics()}` };
    if (styleField && style) setValue(styleField, style);
    // Never put instructions in the spoken script; new AI Studio reads them aloud.
    // If no separate style editor exists, proceed without style rather than corrupting audio.
    setValue(textField, text);
    await sleep(700);
    const before = new Set(audioSources());
    let btn = runButton();
    for (let i = 0; !btn && i < 20; i++) { await sleep(250); btn = runButton(); }
    if (!btn) return { ok: false, error: 'AI Studio’da Run tugmasi faollashmadi. Matn va ovozni tekshiring.' };
    btn.click();
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      await sleep(1500);
      const err = errorText();
      if (err) return { ok: false, error: `AI Studio xatosi: ${err}`, quota: /quota|rate|limit|лимит|exceed/i.test(err) };
      const fresh = audioSources().filter((s) => !before.has(s));
      if (fresh.length) {
        await sleep(800); // let the player finish setting src
        try {
          const audio = await readAudio(fresh[fresh.length - 1]);
          if (audio.size < 2000) continue;
          return { ok: true, ...audio, voiceSelected: voiceOk };
        } catch (e) {
          return { ok: false, error: `Audio o‘qilmadi: ${e?.message || e}` };
        }
      }
    }
    return { ok: false, error: `AI Studio ovozni ${Math.round(timeoutMs / 1000)} soniyada bermadi. ${diagnostics()}` };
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
  console.log('[NurAuto] AI Studio agent ulandi');
})();
