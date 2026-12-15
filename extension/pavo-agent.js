/**
 * NurAuto — Pavo AI video agenti (v1.9.0).
 *
 * app.pavo-ai.work sahifasida ishlaydi (mijozga ko'rinmas, minimallashgan oynada):
 * promptni yozadi, "Generate" bosadi, tayyor video havolasini DOM va tarmoq ilgagi
 * (pavo-hook.js) orqali topib, videoni NurAuto saytiga qaytaradi.
 * Pavo DOM'i noma'lum, shuning uchun elementlar matn/aria-label bo'yicha heuristik qidiriladi.
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || window.__nurPavoAgent) return;
  window.__nurPavoAgent = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => {
    try {
      if (!el || !el.isConnected) return false;
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 4 && r.height > 4 && st.visibility !== 'hidden' && st.display !== 'none';
    } catch { return false; }
  };
  const label = (el) => `${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''} ${el.getAttribute('title') || ''} ${el.textContent || ''}`.toLowerCase().replace(/\s+/g, ' ').trim();
  const ownText = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const enabled = (el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  // ---- Network hook URLs (from pavo-hook.js, MAIN world) ----
  const hookUrls = new Set();
  const hookList = []; // { url, at }
  window.addEventListener('message', (event) => {
    try {
      if (event.source !== window) return;
      const d = event.data;
      if (!d || d.source !== 'nurauto-pavo-hook' || !Array.isArray(d.urls)) return;
      const at = Number(d.at) || Date.now();
      for (const u of d.urls) {
        if (typeof u !== 'string' || !/^https?:\/\//i.test(u) || hookUrls.has(u)) continue;
        hookUrls.add(u);
        hookList.push({ url: u, at });
      }
    } catch { /* ignore */ }
  });

  function isLoginPage() {
    if (/(^|\.)accounts\.google\.com$/.test(location.host)) return true;
    const pwd = [...document.querySelectorAll('input[type="password"]')].some(visible);
    if (pwd) return true;
    const loginBtn = [...document.querySelectorAll('button, a, [role="button"]')].filter(visible)
      .some((el) => /^(sign in|log in|login|войти|kirish)$/i.test(ownText(el)));
    return loginBtn && !promptField();
  }

  function promptField() {
    const list = [...document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""]')]
      .filter(visible).filter((el) => !el.closest('[role="dialog"]'));
    if (!list.length) return null;
    const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
    const preferred = list.filter((el) => /prompt|describe|опиш|tasvir|idea/i.test(label(el)));
    return (preferred.length ? preferred : list).sort((a, b) => area(b) - area(a))[0];
  }

  function clickByText(regex) {
    const el = [...document.querySelectorAll('button, [role="tab"], [role="button"], a')]
      .filter(visible).filter(enabled)
      .find((e) => regex.test((e.textContent || '').trim().replace(/\s+/g, ' ')));
    if (!el) return false;
    el.click();
    return true;
  }

  function generateButton() {
    const re = /^(generate|create|make video|сгенер|созда|yarat)/i;
    const buttons = [...document.querySelectorAll('button, [role="button"]')].filter(visible).filter(enabled)
      .filter((b) => re.test((b.textContent || '').trim()) || re.test(b.getAttribute('aria-label') || ''));
    if (buttons.length <= 1) return buttons[0] || null;
    const field = promptField();
    if (!field) return buttons[0];
    const fr = field.getBoundingClientRect();
    const score = (b) => {
      const r = b.getBoundingClientRect();
      const dy = r.top - fr.bottom;
      return (dy >= -20 ? 0 : 100000) + Math.abs(dy) + Math.abs(r.left - fr.left) * 0.1;
    };
    return buttons.sort((a, b) => score(a) - score(b))[0];
  }

  function setValue(el, value) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, value);
      if ((el.textContent || '').trim() !== value.trim()) {
        el.textContent = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
      }
    }
    el.blur();
  }

  const VIDEO_EXT = /\.(mp4|webm)(\?|#|$)/i;

  function scanVideos() {
    const http = [];
    const blobs = [];
    const add = (src) => {
      if (!src || typeof src !== 'string') return;
      if (src.startsWith('blob:')) { if (!blobs.includes(src)) blobs.push(src); return; }
      if (/^https?:\/\//i.test(src) && !http.includes(src)) http.push(src);
    };
    for (const v of document.querySelectorAll('video')) { add(v.currentSrc); add(v.src); add(v.getAttribute('src')); }
    for (const s of document.querySelectorAll('video source, source')) add(s.src || s.getAttribute('src'));
    for (const a of document.querySelectorAll('a[href], a[download]')) {
      const href = a.href || a.getAttribute('href');
      if (a.hasAttribute('download') || VIDEO_EXT.test(href || '')) add(href);
    }
    return { http, blobs };
  }
  const domVideoUrls = () => scanVideos().http;

  function errorText() {
    const nodes = [...document.querySelectorAll('[role="alert"], [class*="toast"], [class*="snack"], [class*="error"], [class*="notif"]')].filter(visible);
    const text = nodes.map((n) => n.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
    return /fail|error|wrong|try again|limit|quota|busy|queue|ошиб|не удалось|xato/i.test(text) ? text.slice(0, 300) : '';
  }

  // ---- Job state ----
  let pending = null; // { before:Set, startedAt, errorBefore }

  function allKnownUrls() {
    const { http, blobs } = scanVideos();
    return new Set([...http, ...blobs, ...hookUrls]);
  }

  async function submit({ prompt, aspect }) {
    const end = Date.now() + 30000;
    let field = null;
    while (Date.now() < end) {
      field = promptField();
      if (field) break;
      if (isLoginPage()) return { error: 'login', login: true };
      await sleep(500);
    }
    if (!field) return isLoginPage() ? { error: 'login', login: true } : { error: `Pavo sahifasida prompt maydoni topilmadi. ${diagnostics()}` };
    try { clickByText(/text\s*(to|→)\s*video|текст.*видео|matndan video/i); } catch { /* optional */ }
    await sleep(600);
    field = promptField() || field;
    setValue(field, String(prompt || ''));
    if (aspect && /^\d+:\d+$/.test(aspect)) {
      try { clickByText(new RegExp('^\\s*' + aspect.replace(':', '\\s*:\\s*') + '\\s*$')); } catch { /* optional */ }
    }
    await sleep(700);
    pending = { before: allKnownUrls(), startedAt: Date.now(), errorBefore: errorText() };
    const btn = generateButton();
    if (btn) btn.click();
    else if (field && field.isConnected) {
      field.focus();
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
    } else { pending = null; return { error: 'Pavo sahifasida «Generate» tugmasi topilmadi.' }; }
    return { ok: true, usedButton: !!btn };
  }

  function status() {
    if (!pending) return { state: 'idle' };
    const { http, blobs } = scanVideos();
    const fromHook = hookList.filter((h) => h.at >= pending.startedAt - 1000).map((h) => h.url);
    const fresh = [...new Set([...http, ...fromHook])].filter((u) => !pending.before.has(u));
    if (fresh.length) {
      const mp4 = fresh.filter((u) => { try { return /\.mp4$/i.test(new URL(u).pathname); } catch { return false; } });
      const pick = mp4.length ? mp4 : fresh;
      return { state: 'done', url: pick[pick.length - 1] };
    }
    const freshBlobs = blobs.filter((u) => !pending.before.has(u));
    if (freshBlobs.length) return { state: 'done', url: freshBlobs[freshBlobs.length - 1], blob: true };
    const err = errorText();
    if (err && err !== pending.errorBefore) return { state: 'error', error: err, quota: /limit|quota|лимит/i.test(err) };
    if (isLoginPage()) return { state: 'error', error: 'login', login: true };
    return { state: 'pending', elapsedMs: Date.now() - pending.startedAt };
  }

  async function fetchVideo(url) {
    if (typeof url !== 'string' || !/^(https?|blob):/i.test(url)) return { error: 'Video havolasi noto‘g‘ri.' };
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return { error: `video HTTP ${res.status}` };
    const blob = await res.blob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf.length < 20000) return { error: `Video juda kichik (${buf.length} bayt).` };
    if (buf.length > 60 * 1024 * 1024) return { error: 'Video 60 MB dan katta.' };
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { base64: btoa(bin), mimeType: blob.type || 'video/mp4', size: buf.length };
  }

  function diagnostics() {
    const btns = [...document.querySelectorAll('button')].filter(visible)
      .map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)).filter(Boolean).slice(0, 20);
    return `url=${location.pathname} textareas=${document.querySelectorAll('textarea').length} buttons=${document.querySelectorAll('button').length} [${btns.join(' | ')}]`;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    const fail = (e) => respond({ error: e?.message || String(e) });
    switch (msg?.type) {
      case 'PAVO_PING':
        respond({ ok: true, href: location.href, login: isLoginPage(), hasPrompt: !!promptField() });
        return false;
      case 'PAVO_SUBMIT':
        submit(msg).then(respond, fail);
        return true;
      case 'PAVO_STATUS':
        try { respond(status()); } catch (e) { fail(e); }
        return false;
      case 'PAVO_FETCH':
        fetchVideo(msg.url).then(respond, fail);
        return true;
      case 'PAVO_RESET':
        pending = null;
        respond({ ok: true });
        return false;
      case 'PAVO_DIAG':
        respond({ ok: true, diag: diagnostics() });
        return false;
      default:
        return false;
    }
  });

  try { globalThis.__nurPavoAgentTest = { label, visible, status, domVideoUrls, errorText }; } catch { /* ignore */ }
  console.log('[NurAuto] Pavo agent ulandi');
})();
