/**
 * flow.google.com ichida ishlaydigan agent.
 *
 * Background'dan bitta prompt oladi → promptni yozadi → Generate bosadi →
 * natija paydo bo'lishini kutadi → media'ni base64 ga o'girib qaytaradi.
 */

(() => {
  'use strict';

  const SEL = self.FLOW_SELECTORS;
  const RATE_PHRASES = self.RATE_LIMIT_PHRASES;
  const FAIL_PHRASES = self.FAILURE_PHRASES;

  let overrides = {};
  chrome.storage.local.get('selectorOverrides').then((r) => {
    overrides = r.selectorOverrides || {};
  }).catch(() => {});

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Selektor ro'yxatidan birinchi topilgan ko'rinadigan elementni qaytaradi */
  function findOne(key) {
    const list = [].concat(overrides[key] || [], SEL[key] || []);
    for (const sel of list) {
      let nodes;
      try {
        nodes = document.querySelectorAll(sel);
      } catch {
        continue;
      }
      for (const node of nodes) {
        if (isVisible(node)) return node;
      }
    }
    return null;
  }

  function findAll(key) {
    const list = [].concat(overrides[key] || [], SEL[key] || []);
    const out = [];
    for (const sel of list) {
      try {
        out.push(...document.querySelectorAll(sel));
      } catch { /* noop */ }
    }
    return out;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * React boshqaradigan input'ga qiymat yozish.
   * Oddiy `el.value = x` ishlamaydi — React o'z state'ini bilmaydi.
   */
  function setInputValue(el, value) {
    if (el.isContentEditable) {
      el.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.addRange(range);
      document.execCommand('insertText', false, value);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
      return;
    }

    const proto = el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

    el.focus();
    if (setter) setter.call(el, value);
    else el.value = value;

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** Sahifada limit/xato matnini qidirish */
  function scanPageText(phrases) {
    const text = (document.body?.innerText || '').toLowerCase();
    return phrases.find((p) => text.includes(p)) || null;
  }

  /** Hozirgi media elementlarining src to'plami — yangisini farqlash uchun */
  function mediaFingerprint() {
    const set = new Set();
    for (const el of findAll('resultMedia')) {
      const src = el.currentSrc || el.src || el.getAttribute('src');
      if (src) set.add(src);
    }
    return set;
  }

  /** Generatsiya tugashini kutish: yangi media src paydo bo'lsa qaytaradi */
  async function waitForNewMedia(before, timeoutMs) {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const limitHit = scanPageText(RATE_PHRASES);
      if (limitHit) {
        return { rateLimited: true, phrase: limitHit };
      }

      const failed = scanPageText(FAIL_PHRASES);

      for (const el of findAll('resultMedia')) {
        const src = el.currentSrc || el.src || el.getAttribute('src');
        if (!src || before.has(src)) continue;
        if (src.startsWith('data:image/svg')) continue;

        // Video bo'lsa metadata yuklanishini kutamiz
        if (el.tagName === 'VIDEO' && el.readyState < 1) continue;

        return { src, isVideo: el.tagName === 'VIDEO' || el.tagName === 'SOURCE' };
      }

      if (failed && !findOne('loadingIndicator')) {
        return { failed: true, phrase: failed };
      }

      await sleep(700);
    }

    return { timeout: true };
  }

  /** Media URL'ni base64 ga o'girish */
  async function fetchAsBase64(src) {
    const res = await fetch(src, { credentials: 'include' });
    if (!res.ok) throw new Error(`Media yuklanmadi: HTTP ${res.status}`);

    const blob = await res.blob();
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);

    // Katta fayllar uchun bo'lak-bo'lak — stack overflow bo'lmasin
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }

    return {
      base64: btoa(binary),
      mimeType: blob.type || 'application/octet-stream',
      size: blob.size,
    };
  }

  /** Bitta promptni Flow'da generatsiya qilish */
  async function generate(item, timeoutMs) {
    const input = findOne('promptInput');
    if (!input) {
      return { ok: false, error: 'Prompt maydoni topilmadi — Flow sahifasi ochiqligini tekshiring', fatal: true };
    }

    const before = mediaFingerprint();

    setInputValue(input, item.prompt);
    await sleep(350);

    // Submit: avval tugma, bo'lmasa Enter
    const btn = findOne('submitButton');
    if (btn) {
      btn.click();
    } else {
      input.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true,
      }));
    }

    const result = await waitForNewMedia(before, timeoutMs);

    if (result.rateLimited) {
      return { ok: false, rateLimited: true, error: `Limit: ${result.phrase}` };
    }
    if (result.failed) {
      return { ok: false, error: `Flow xatosi: ${result.phrase}` };
    }
    if (result.timeout) {
      return { ok: false, error: `Vaqt tugadi (${Math.round(timeoutMs / 1000)}s)` };
    }

    try {
      const media = await fetchAsBase64(result.src);
      return {
        ok: true,
        mimeType: media.mimeType,
        base64: media.base64,
        size: media.size,
        isVideo: result.isVideo || media.mimeType.startsWith('video/'),
      };
    } catch (err) {
      return { ok: false, error: err.message || 'Media o\'qilmadi' };
    }
  }

  // ── Background bilan aloqa ──
  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    if (msg?.type === 'FLOW_PING') {
      respond({
        ok: true,
        ready: Boolean(findOne('promptInput')),
        url: location.href,
      });
      return false;
    }

    if (msg?.type === 'FLOW_GENERATE') {
      generate(msg.item, msg.timeoutMs || 180000)
        .then(respond)
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true; // async
    }

    return false;
  });

  console.log('[NurAuto] Flow agent yuklandi:', location.href);
})();
