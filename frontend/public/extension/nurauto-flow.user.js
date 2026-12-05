// ==UserScript==
// @name         NurAuto Flow Bridge (v1.4.0 — #01..#NN Shablon + Auto "continue" har 6 ta rasmda)
// @namespace    https://nurautoklentga.vercel.app/
// @version      1.5.2
// @description  flow.google.com da "+ Новый проект" bosadi, #01..#NN shablonni bitta xabarda yuboradi va har 6 ta rasmdan keyin avtomatik "continue" yozib oxirigacha generatsiya qiladi.
// @author       NurAuto
// @match        https://nurautoklentga.vercel.app/*
// @match        https://*.vercel.app/*
// @match        http://localhost:3000/*
// @match        https://flow.google.com/*
// @match        https://*.flow.google.com/*
// @match        https://labs.google/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.5.2';
  const JOB_KEY = 'nurauto_flow_job_v1';
  const EVENT_KEY = 'nurauto_flow_event_v1';
  const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  const DEFAULT_HEADER =
    'I am making a history explainer video. Generate the images below ONE BY ONE, as separate images, in order. Do not combine them and do not skip any.';
  const DEFAULT_STYLE =
    'flat 2D vector cartoon illustration, simple expressive characters with big heads and thick black outlines, educational history explainer style, slightly humorous, clean simple backgrounds, muted earthy palette (olive, brown, slate blue, sand) with bright red and yellow accents, 16:9 landscape, no text, no watermark, no gore.';
  const DEFAULT_BATCH_RULE =
    'Before each image write only its number (e.g. "#06"). After every 6 images, stop and wait until I write "continue".';

  const isFlowSite =
    location.hostname.includes('flow.google.com') ||
    location.hostname.includes('labs.google');

  function setStore(key, val) {
    const serialized = JSON.stringify(val);
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(key, serialized);
        return;
      }
    } catch {}
    try {
      localStorage.setItem(key, serialized);
    } catch {}
  }

  function getStore(key) {
    try {
      if (typeof GM_getValue === 'function') {
        const raw = GM_getValue(key, null);
        if (raw) return JSON.parse(raw);
      }
    } catch {}
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  function cleanSceneText(raw) {
    return String(raw || '')
      .replace(/^Cinematic 4K,\s*YouTube thumbnail quality,\s*/i, '')
      .replace(
        /,?\s*horror atmosphere,\s*dramatic lighting,\s*high contrast,\s*photorealistic,\s*movie poster style,\s*16:9 aspect ratio,?\s*/gi,
        ', '
      )
      .replace(/\s*Same scene,\s*(same location,\s*same characters,\s*)?shot \d+ of \d+\.?/gi, '')
      .replace(/,\s*,/g, ',')
      .replace(/^[,\s]+|[,\s.]+$/g, '')
      .trim();
  }

  function buildMasterTemplateFromItems(items) {
    if (items.length === 1) {
      return items[0].prompt;
    }

    const lines = items.map((item, idx) => {
      const raw = String(item.prompt || '').trim();
      if (/^#\d+\b/.test(raw)) return raw;
      const num = String(idx + 1).padStart(2, '0');
      const cleaned = cleanSceneText(raw) || raw;
      return `#${num} ${cleaned}`;
    });

    return [
      DEFAULT_HEADER,
      '',
      `STYLE for EVERY image (keep it identical across all images): ${DEFAULT_STYLE}`,
      '',
      DEFAULT_BATCH_RULE,
      '',
      lines.join('\n\n'),
    ].join('\n');
  }

  // ============================================================================
  // PART 1: NURAUTO STUDIO PAGE BRIDGE (nurautoklentga.vercel.app)
  // ============================================================================
  if (!isFlowSite) {
    function injectMeta() {
      const head = document.head || document.documentElement;
      let m1 = document.querySelector('meta[name="nurauto-flow-extension"]');
      if (!m1) {
        m1 = document.createElement('meta');
        m1.name = 'nurauto-flow-extension';
        head.appendChild(m1);
      }
      m1.content = VERSION;

      let m2 = document.querySelector('meta[name="nurauto-flow-ext"]');
      if (!m2) {
        m2 = document.createElement('meta');
        m2.name = 'nurauto-flow-ext';
        head.appendChild(m2);
      }
      m2.content = VERSION;
    }
    injectMeta();

    function sendToPage(payload) {
      const full = { source: 'nurauto-ext', ...payload };
      try {
        pageWin.postMessage(full, '*');
      } catch {}
      try {
        window.postMessage(full, '*');
      } catch {}
      try {
        document.documentElement.setAttribute(
          'data-nurauto-event',
          JSON.stringify({ ts: Date.now() + Math.random(), payload: full })
        );
      } catch {}
    }

    sendToPage({ type: 'READY', version: VERSION });

    let lastEventTs = 0;
    function handleIncomingEvent(raw) {
      if (!raw) return;
      let evt = raw;
      if (typeof raw === 'string') {
        try {
          evt = JSON.parse(raw);
        } catch {
          return;
        }
      }
      if (!evt || !evt.ts || evt.ts <= lastEventTs) return;
      lastEventTs = evt.ts;
      if (evt.payload) {
        sendToPage(evt.payload);
      }
    }

    try {
      if (typeof GM_addValueChangeListener === 'function') {
        GM_addValueChangeListener(EVENT_KEY, (_name, _oldVal, newVal) => {
          handleIncomingEvent(newVal);
        });
      }
    } catch {}

    let lastJobTs = 0;

    function startJobRequest(jobId, items, customMasterPrompt) {
      if (!Array.isArray(items) || items.length === 0) return;
      const masterPrompt =
        typeof customMasterPrompt === 'string' && customMasterPrompt.trim()
          ? customMasterPrompt.trim()
          : buildMasterTemplateFromItems(items);

      const job = {
        id: jobId || 'job-' + Date.now(),
        items,
        masterPrompt,
        stage: 'need_initial_send',
        capturedCount: 0,
        capturedUrls: [],
        batchesSent: 0,
        lastSentAt: 0,
        createdAt: Date.now(),
      };
      setStore(JOB_KEY, job);

      sendToPage({
        type: 'PROGRESS',
        jobId: job.id,
        done: 0,
        total: items.length,
        batchSize: 6,
        message: 'flow.google.com ochilmoqda va #01..#NN shablon yuborilmoqda...',
      });

      const targetUrl = 'https://labs.google/fx/ru/tools/flow';
      try {
        if (typeof GM_openInTab === 'function') {
          GM_openInTab(targetUrl, { active: true, insert: true });
        } else {
          pageWin.open(targetUrl, '_blank');
        }
      } catch {
        pageWin.open(targetUrl, '_blank');
      }
    }

    setInterval(() => {
      injectMeta();
      const evt = getStore(EVENT_KEY);
      if (evt) handleIncomingEvent(evt);

      const rawJob = document.documentElement.getAttribute('data-nurauto-job');
      if (rawJob) {
        try {
          const parsed = JSON.parse(rawJob);
          if (parsed && parsed.ts && parsed.ts > lastJobTs && Array.isArray(parsed.items)) {
            lastJobTs = parsed.ts;
            document.documentElement.removeAttribute('data-nurauto-job');
            startJobRequest(parsed.jobId, parsed.items, parsed.masterPrompt);
          }
        } catch {}
      }
    }, 400);

    function onWindowMessage(event) {
      const msg = event.data;
      if (!msg) return;
      if (msg.source !== 'nurauto' && msg.source !== 'nurauto-web') return;

      if (msg.type === 'PING' || msg.type === 'NURAUTO_EXT_PING') {
        injectMeta();
        sendToPage({ type: 'PONG', version: VERSION });
        return;
      }

      if (msg.type === 'CANCEL' || msg.type === 'NURAUTO_CANCEL_FLOW') {
        setStore(JOB_KEY, null);
        return;
      }

      if (msg.type === 'START' || msg.type === 'NURAUTO_RUN_FLOW') {
        const ts = msg.ts || Date.now();
        if (ts <= lastJobTs) return;
        lastJobTs = ts;
        startJobRequest(msg.jobId, msg.items, msg.masterPrompt);
      }
    }

    window.addEventListener('message', onWindowMessage);
    if (pageWin !== window) {
      try {
        pageWin.addEventListener('message', onWindowMessage);
      } catch {}
    }

    return;
  }

  // ============================================================================
  // PART 2: GOOGLE FLOW AUTOMATION AGENT (flow.google.com / labs.google)
  // ============================================================================
  function emitToStudio(payload) {
    setStore(EVENT_KEY, { ts: Date.now() + Math.random(), payload });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  }

  function humanClick(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    } catch {}
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const opts = { bubbles: true, cancelable: true, view: pageWin, clientX: x, clientY: y };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
    return true;
  }

  function findPromptInput() {
    const selectors = [
      'textarea[placeholder*="Что вы хотите" i]',
      'textarea[placeholder*="хотите создать" i]',
      'textarea[placeholder*="Опишите" i]',
      'textarea[placeholder*="Введите" i]',
      'textarea[placeholder*="Создайте" i]',
      'textarea[placeholder*="промпт" i]',
      'textarea[placeholder*="prompt" i]',
      'textarea[placeholder*="describe" i]',
      'textarea[placeholder*="create" i]',
      'textarea[placeholder*="generate" i]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'textarea:not([disabled])',
    ];
    for (const sel of selectors) {
      try {
        const list = document.querySelectorAll(sel);
        for (const el of list) {
          if (isVisible(el)) return el;
        }
      } catch {}
    }
    return null;
  }

  function findNewProjectButton() {
    const phrases = [
      'новый проект',
      '+ новый проект',
      'создать проект',
      'new project',
      '+ new project',
      'create project',
      'start project',
      'yangi loyiha',
    ];
    const nodes = document.querySelectorAll('button, a, [role="button"]');
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const text = ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || ''))
        .trim()
        .toLowerCase();
      if (!text || text.length > 80) continue;
      if (phrases.some((p) => text.includes(p))) {
        return el;
      }
    }
    return null;
  }

  function isFlowGenerating() {
    const buttons = document.querySelectorAll('button, [role="button"]');
    for (const btn of buttons) {
      if (!isVisible(btn)) continue;
      const txt = (
        (btn.innerText || btn.textContent || '') +
        ' ' +
        (btn.getAttribute('aria-label') || '') +
        ' ' +
        (btn.getAttribute('title') || '')
      )
        .trim()
        .toLowerCase();
      if (
        txt === 'остановить' ||
        txt.includes('остановить') ||
        txt === 'stop' ||
        txt.includes('stop generating')
      ) {
        return true;
      }
    }

    const allSpans = document.querySelectorAll('span, div');
    for (const el of allSpans) {
      if (el.children.length > 0) continue;
      const t = (el.textContent || '').trim();
      if (/^\d{1,2}\s*%$/.test(t) && isVisible(el)) {
        return true;
      }
    }

    return false;
  }

  function promptValue(el) {
    return el && (el.isContentEditable || el.getAttribute('contenteditable') === 'true')
      ? (el.innerText || el.textContent || '')
      : (el?.value || '');
  }

  function normalizePrompt(text) {
    // Flow's editor can render the same text as separate DOM nodes without
    // linebreaks, or insert nonbreaking/zero-width spaces on mobile.
    return String(text || '').normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]+/gu, '');
  }

  function samePrompt(actual, expected) {
    return normalizePrompt(actual) === normalizePrompt(expected);
  }

  function editorHasPrompt(el, text) {
    if (!el) return false;
    // innerText may reflect only visible rendered lines; textContent may keep
    // all lines but lose their separators. Check both without accepting cuts.
    return samePrompt(promptValue(el), text) ||
      ((el.isContentEditable || el.getAttribute('contenteditable') === 'true') && samePrompt(el.textContent || '', text));
  }

  function countPromptMessages(text) {
    const needle = normalizePrompt(text);
    if (!needle || !document.body) return 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('textarea, input, [contenteditable]:not([contenteditable="false"]), #nurauto-flow-banner')) continue;
      parts.push(node.nodeValue || '');
    }
    const haystack = normalizePrompt(parts.join(''));
    let count = 0;
    let offset = 0;
    while ((offset = haystack.indexOf(needle, offset)) !== -1) {
      count++;
      offset += needle.length;
    }
    return count;
  }

  function setPromptValue(el, text) {
    el.focus();
    if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
      // Mutating textContent first bypasses React/Lexical's editing state. Use
      // the browser editing command so the editor receives a real input event.
      let inserted = false;
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
        inserted = document.execCommand('insertText', false, text);
      } catch {}
      if (!inserted) {
        // Last resort for simple contenteditable implementations.
        el.textContent = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      }
      return;
    }
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, text);
    else el.value = text;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findSubmitButton(inputEl) {
    if (isFlowGenerating()) return null;
    const words = ['отправить', 'сгенерировать', 'создать', 'generate', 'submit', 'send', 'arrow_upward', 'arrow_forward'];
    const forbidden = ['остановить', 'stop', 'cancel', 'отмена', 'new project', 'новый проект', 'add', 'добавить', 'прикрепить'];
    let parent = inputEl?.parentElement;
    for (let depth = 0; depth < 6 && parent; depth++, parent = parent.parentElement) {
      const buttons = parent.querySelectorAll('button:not([disabled]), [role="button"]:not([aria-disabled="true"])');
      for (const btn of buttons) {
        if (!isVisible(btn)) continue;
        const label = ((btn.innerText || btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '')).trim().toLowerCase();
        if (forbidden.some((word) => label.includes(word))) continue;
        if (btn.getAttribute('type') === 'submit' || words.some((word) => label.includes(word))) return btn;
      }
    }
    return null;
  }

  function getGeneratedImageUrls() {
    const urls = [];
    const imgs = document.querySelectorAll('img[src]');
    for (const img of imgs) {
      const src = img.currentSrc || img.src || img.getAttribute('src');
      if (!src) continue;
      if (src.startsWith('data:image/svg')) continue;
      const rect = img.getBoundingClientRect();
      const w = img.naturalWidth || rect.width;
      const h = img.naturalHeight || rect.height;
      if (w >= 180 && h >= 100) {
        if (!urls.includes(src)) {
          urls.push(src);
        }
      }
    }
    return urls;
  }

  async function fetchAsBase64(src) {
    const res = await fetch(src, { credentials: 'include' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return {
      base64: btoa(binary),
      mimeType: blob.type || 'image/png',
    };
  }

  function showFloatingBanner(text) {
    let banner = document.getElementById('nurauto-flow-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'nurauto-flow-banner';
      banner.style.cssText =
        'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:linear-gradient(135deg,#7c3aed,#db2777);color:#fff;padding:10px 18px;border-radius:999px;font-family:system-ui,sans-serif;font-size:13px;font-weight:700;box-shadow:0 8px 28px rgba(0,0,0,0.45);pointer-events:none;white-space:nowrap;';
      document.body.appendChild(banner);
    }
    banner.textContent = '⚡ NurAuto: ' + text;
  }

  async function sendTextToFlowChat(text) {
    let input = findPromptInput();
    if (!input || isFlowGenerating()) return { ok: false, error: 'Flow prompt maydoni topilmadi yoki Flow band.' };
    // Compare against messages already on the page, excluding editable inputs.
    // This avoids mistaking an old message for a fresh submission.
    const messagesBefore = countPromptMessages(text);
    const messageAppeared = () => countPromptMessages(text) > messagesBefore;

    for (let attempt = 0; attempt < 2; attempt++) {
      setPromptValue(input, text);
      await sleep(650);
      input = findPromptInput();
      if (input && editorHasPrompt(input, text)) break;
      // Some mobile editors immediately move the message into the conversation.
      // Do not insert or submit again if we can see that new message.
      if (messageAppeared() || isFlowGenerating()) return { ok: true };
      if (!input || attempt === 1) {
        return { ok: false, error: 'Flow promptni to‘liq tasdiqlamadi. Flow oynasini tekshiring; qayta yuborishdan oldin xabar bor-yo‘qligini ko‘ring.' };
      }
    }
    if (isFlowGenerating()) return { ok: true };

    const submitBtn = findSubmitButton(input);
    if (submitBtn) {
      humanClick(submitBtn);
    } else {
      input.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true,
      }));
    }
    await sleep(1200);
    if (isFlowGenerating() || messageAppeared()) return { ok: true };
    return { ok: false, error: 'Yuborilganini tasdiqlab bo‘lmadi. Flow oynasini tekshiring; takror yuborishdan oldin kuting.' };
  }

  let busy = false;

  async function processActiveJob() {
    if (busy) return;
    const job = getStore(JOB_KEY);
    if (!job || !Array.isArray(job.items) || job.items.length === 0) return;

    if (Date.now() - (job.createdAt || 0) > 60 * 60 * 1000) {
      setStore(JOB_KEY, null);
      return;
    }

    busy = true;
    try {
      const input = findPromptInput();
      if (!input) {
        const newProjBtn = findNewProjectButton();
        if (newProjBtn) {
          showFloatingBanner('"+ Новый проект" tugmasi bosilmoqda...');
          humanClick(newProjBtn);
          await sleep(2500);
          busy = false;
          return;
        }
        showFloatingBanner('Flow loyiha oynasi ochilishi kutilmoqda...');
        busy = false;
        return;
      }

      // STAGE 1: Send the single Master Template (#01..#NN + "After every 6 images, stop and wait until I write 'continue'")
      if (!job.stage || job.stage === 'need_initial_send') {
        if (isFlowGenerating()) {
          showFloatingBanner('Flow band — tugashi kutilmoqda...');
          busy = false;
          return;
        }

        job.baselineUrls = getGeneratedImageUrls();
        job.capturedUrls = [];
        job.capturedCount = 0;

        const masterPrompt =
          job.masterPrompt || buildMasterTemplateFromItems(job.items);
        showFloatingBanner(
          `#01..#${String(job.items.length).padStart(2, '0')} shablon Flow'ga yuborilmoqda...`
        );

        const sent = await sendTextToFlowChat(masterPrompt);
        if (!sent.ok) {
          emitToStudio({ type: 'ERROR', jobId: job.id, error: sent.error });
          showFloatingBanner(sent.error);
          setStore(JOB_KEY, null);
          busy = false;
          return;
        }
        if (sent.ok) {
          job.stage = 'monitoring_batches';
          job.batchesSent = 1;
          job.lastSentAt = Date.now();
          job.lastNewImageAt = Date.now();
          setStore(JOB_KEY, job);

          emitToStudio({
            type: 'PROGRESS',
            jobId: job.id,
            done: 0,
            total: job.items.length,
            batchSize: 6,
            message: `Prompt yuborishga urinildi. Flow javobi kutilmoqda (0/${job.items.length})...`,
          });
          showFloatingBanner(
            `Flow javobi kutilmoqda (0/${job.items.length})...`
          );
          await sleep(4000);
        }
        busy = false;
        return;
      }

      // STAGE 2: Monitor images & auto-send "continue" after every 6 images when Flow stops!
      if (job.stage === 'monitoring_batches') {
        const baselineSet = new Set(job.baselineUrls || []);
        const capturedSet = new Set(job.capturedUrls || []);
        const currentUrls = getGeneratedImageUrls();

        for (const src of currentUrls) {
          if (baselineSet.has(src) || capturedSet.has(src)) continue;
          const itemIndex = job.capturedCount || 0;
          if (itemIndex >= job.items.length) break;
          const targetItem = job.items[itemIndex];

          try {
            const mediaData = await fetchAsBase64(src);
            capturedSet.add(src);
            job.capturedUrls = Array.from(capturedSet);
            job.capturedCount = (job.capturedCount || 0) + 1;
            job.lastNewImageAt = Date.now();
            setStore(JOB_KEY, job);
            emitToStudio({
              type: 'ITEM',
              jobId: job.id,
              id: targetItem.id,
              mimeType: mediaData.mimeType,
              base64: mediaData.base64,
              isVideo: false,
            });
          } catch {
            // Retry this result first; skipping it shifts every later image.
            break;
          }

          emitToStudio({
            type: 'PROGRESS',
            jobId: job.id,
            done: Math.min(job.capturedCount, job.items.length),
            total: job.items.length,
            batchSize: 6,
            message: `Flow'da #${String(Math.min(job.capturedCount, job.items.length)).padStart(2, '0')} rasm tayyor (${Math.min(job.capturedCount, job.items.length)}/${job.items.length})`,
          });
        }

        if ((job.capturedCount || 0) >= job.items.length) {
          emitToStudio({
            type: 'DONE',
            jobId: job.id,
            stats: {
              done: job.items.length,
              total: job.items.length,
              cancelled: false,
            },
          });
          showFloatingBanner(`Barcha ${job.items.length} ta rasm tayyor! ✓`);
          setStore(JOB_KEY, null);
          busy = false;
          return;
        }

        const generatingNow = isFlowGenerating();
        const msSinceLastSend = Date.now() - (job.lastSentAt || 0);

        if (generatingNow || msSinceLastSend < 12000) {
          showFloatingBanner(
            `Generatsiya davom etmoqda (${job.capturedCount || 0}/${job.items.length})...`
          );
          busy = false;
          return;
        }

        // Never send 'continue' without six NEW captured images. In particular,
        // an empty page is not evidence the initial prompt was submitted.
        const sinceLastBatch = (job.capturedCount || 0) - (job.lastContinueCount || 0);
        if (sinceLastBatch < 6) {
          if (Date.now() - (job.lastNewImageAt || job.lastSentAt || 0) > 180000) {
            const error = 'Flow’da yangi rasm aniqlanmadi. Flow oynasini tekshiring; prompt NurAuto shablonida qolgan.';
            emitToStudio({ type: 'ERROR', jobId: job.id, error });
            showFloatingBanner(error);
            setStore(JOB_KEY, null);
          } else {
            showFloatingBanner(`Flow javobi kutilmoqda (${job.capturedCount || 0}/${job.items.length})...`);
          }
          busy = false;
          return;
        }

        // Wait 3.5s and verify Flow has stopped and is waiting for "continue"
        await sleep(3500);
        if (isFlowGenerating()) {
          busy = false;
          return;
        }

        if ((job.capturedCount || 0) >= job.items.length) {
          busy = false;
          return;
        }

        const maxContinues = Math.ceil(job.items.length / 4) + 5;
        if ((job.batchesSent || 1) >= maxContinues) {
          emitToStudio({
            type: 'DONE',
            jobId: job.id,
            stats: {
              done: job.capturedCount || 0,
              total: job.items.length,
              cancelled: false,
            },
          });
          showFloatingBanner(`Generatsiya yakunlandi (${job.capturedCount || 0}/${job.items.length}) ✓`);
          setStore(JOB_KEY, null);
          busy = false;
          return;
        }

        // Send exact "continue" as instructed in the prompt template!
        showFloatingBanner(
          `6 ta rasm tugadi — "continue" yuborilmoqda (${job.capturedCount || 0}/${job.items.length})...`
        );

        const sentContinue = await sendTextToFlowChat('continue');
        if (!sentContinue.ok) {
          emitToStudio({ type: 'ERROR', jobId: job.id, error: sentContinue.error });
          showFloatingBanner(sentContinue.error);
          setStore(JOB_KEY, null);
          busy = false;
          return;
        }
        if (sentContinue.ok) {
          job.lastContinueCount = job.capturedCount || 0;
          job.batchesSent = (job.batchesSent || 1) + 1;
          job.lastSentAt = Date.now();
          setStore(JOB_KEY, job);

          emitToStudio({
            type: 'PROGRESS',
            jobId: job.id,
            done: job.capturedCount || 0,
            total: job.items.length,
            batchSize: 6,
            message: `6 ta rasmdan so'ng "continue" yuborildi (${job.capturedCount || 0}/${job.items.length})...`,
          });
          await sleep(4000);
        }
      }
    } catch (err) {
      console.error('[NurAuto Userscript Error]', err);
      const error = 'Flow avtomatizatsiyasida xato. NurAuto shablonini tekshirib, qayta urinib ko‘ring.';
      emitToStudio({ type: 'ERROR', jobId: job.id, error });
      showFloatingBanner(error);
      setStore(JOB_KEY, null);
    } finally {
      busy = false;
    }
  }

  setInterval(processActiveJob, 1800);
  setTimeout(processActiveJob, 900);
})();
