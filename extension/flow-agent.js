/**
 * flow.google.com ichida ishlaydigan content script (v1.7.0).
 *
 * Bosh sahifadagi "+ Новый проект" ("+ New project") tugmasini avtomatik
 * bosadi, barcha promptlarni bitta xabarda ("20 tasini birdaniga generatsiya qil va davom et")
 * yuboradi, limitdan so'ng "Next (8 tadan davom et)" yuboradi va rasmlarni qaytaradi.
 */

(() => {
  'use strict';

  const {
    FLOW_SELECTORS,
    FLOW_CONFIG,
    QUESTION_PHRASES,
    NEW_PROJECT_PHRASES,
    SUBMIT_BUTTON_PHRASES,
  } = window.__nurautoFlow;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  }

  function findOne(group) {
    for (const sel of FLOW_SELECTORS[group] || []) {
      try {
        const list = document.querySelectorAll(sel);
        for (const el of list) {
          if (isVisible(el)) return el;
        }
      } catch {}
    }
    return null;
  }

  function simulateClick(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    } catch {}
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const eventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
    };
    el.dispatchEvent(new PointerEvent('pointerdown', eventInit));
    el.dispatchEvent(new MouseEvent('mousedown', eventInit));
    el.dispatchEvent(new PointerEvent('pointerup', eventInit));
    el.dispatchEvent(new MouseEvent('mouseup', eventInit));
    el.click();
    return true;
  }

  function findNewProjectButton() {
    const bySelector = findOne('newProjectButton');
    if (bySelector) return bySelector;

    const candidates = document.querySelectorAll('button, a, [role="button"]');
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || el.textContent || '').trim().toLowerCase();
      const aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      const combined = `${text} ${aria}`.trim();
      if (!combined || combined.length > 80) continue;

      if (NEW_PROJECT_PHRASES.some((p) => combined.includes(p.toLowerCase()))) {
        return el;
      }
    }
    return null;
  }

  async function ensureProjectWorkspace(timeoutMs = 20000) {
    const existingInput = findOne('promptInput');
    if (existingInput) {
      return { ok: true, input: existingInput, clickedNewProject: false };
    }

    const deadline = Date.now() + timeoutMs;
    let clicked = false;

    while (Date.now() < deadline) {
      const input = findOne('promptInput');
      if (input) {
        return { ok: true, input, clickedNewProject: clicked };
      }

      if (!clicked) {
        const newProjBtn = findNewProjectButton();
        if (newProjBtn) {
          simulateClick(newProjBtn);
          clicked = true;
          await sleep(1800);
          continue;
        }
      } else {
        const retryBtn = findNewProjectButton();
        if (retryBtn && !findOne('promptInput')) {
          simulateClick(retryBtn);
          await sleep(1800);
          continue;
        }
      }

      await sleep(500);
    }

    const finalInput = findOne('promptInput');
    return {
      ok: Boolean(finalInput),
      input: finalInput,
      clickedNewProject: clicked,
    };
  }

  /**
   * Ko'rinadigan matni berilgan satrlardan birini o'z ichiga olgan element.
   *
   * Ibora tartibi ustun: avval BIRINCHI ibora butun sahifadan qidiriladi,
   * topilmasagina keyingisiga o'tiladi. Aks holda "Nano Banana Lite"
   * so'ralganda DOM'da oldinroq turgan "Nano Banana" tanlanib qolardi —
   * ya'ni kredit yemaydigani o'rniga kredit yeydigani.
   */
  function findByText(selectorGroup, phrases) {
    const wanted = phrases.map((p) => p.toLowerCase());
    const candidates = [];

    for (const sel of FLOW_SELECTORS[selectorGroup] || []) {
      let nodes;
      try {
        nodes = document.querySelectorAll(sel);
      } catch {
        continue;
      }
      for (const el of nodes) {
        if (!isVisible(el)) continue;
        const text = (el.innerText || el.textContent || '').trim().toLowerCase();
        if (!text || text.length > 120) continue;
        candidates.push({ el, text });
      }
    }

    for (const phrase of wanted) {
      // Aniq mos kelgani avval, keyin ichida saqlagani
      const exact = candidates.find((c) => c.text === phrase);
      if (exact) return { el: exact.el, text: exact.text, phrase };

      const partial = candidates.find((c) => c.text.includes(phrase));
      if (partial) return { el: partial.el, text: partial.text, phrase };
    }

    return { el: null, seen: candidates.map((c) => c.text) };
  }

  /**
   * Generatsiya sozlamalarini qo'yish: model va bir promptdan nechta rasm.
   *
   * Flow'da model tanlovi kreditga ta'sir qiladi — "Nano Banana Lite"
   * kredit yemaydi, shuning uchun uzoq generatsiyalar uchun shu kerak.
   *
   * Sozlash bo'lmasa generatsiya baribir davom etadi: faqat ogohlantirish
   * yuboriladi, chunki interfeys o'zgargan bo'lishi mumkin.
   */
  async function configureFlow(cfg) {
    const want = cfg || FLOW_CONFIG;
    const report = { model: null, outputs: null, notes: [] };

    // ── Model ──
    // Avval sozlamalar panelini ochamiz (ochilmasa ham variantlar
    // sahifada turgan bo'lishi mumkin)
    const settings = findOne('settingsButton');
    if (settings) {
      simulateClick(settings);
      await sleep(900);
    } else {
      report.notes.push('sozlamalar tugmasi topilmadi');
    }

    const model = findByText('menuOption', want.modelMatch);
    if (model.el) {
      simulateClick(model.el);
      report.model = model.text;
      await sleep(700);
    } else {
      report.notes.push(
        `model "${want.modelMatch[0]}" topilmadi` +
        (model.seen?.length ? ` (ko'ringanlari: ${model.seen.slice(0, 6).join(' | ')})` : '')
      );
    }

    // ── Bir promptdan nechta rasm ──
    const outputs = findOne('outputsControl');
    if (outputs) {
      const target = String(want.outputsPerPrompt);
      try {
        if (outputs.tagName === 'SELECT') {
          const opt = [...outputs.options].find((o) => o.value === target || o.text.trim() === target);
          if (opt) {
            outputs.value = opt.value;
            outputs.dispatchEvent(new Event('change', { bubbles: true }));
            report.outputs = target;
          } else {
            report.notes.push(`${target} varianti ro'yxatda yo'q`);
          }
        } else {
          setInputValue(outputs, target);
          report.outputs = target;
        }
      } catch (err) {
        report.notes.push(`chiqish soni qo'yilmadi: ${err?.message || err}`);
      }
      await sleep(400);
    } else {
      report.notes.push('chiqish soni boshqaruvi topilmadi');
    }

    // Panelni yopamiz — prompt maydonini to'smasin
    try {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    } catch {}
    await sleep(300);

    console.log('[NurAuto] Flow sozlandi:', report);
    return report;
  }

  /**
   * Flow oxirgi javobida tasdiq so'raganmi?
   *
   * Limit tugaganda Flow o'zi "8 tadan davom etaymi?" deb so'raydi va
   * javob kutib to'xtaydi. Buni tanimasak, kengaytma "continue" yuborib
   * savolni javobsiz qoldirardi va generatsiya o'sha yerda qotib qolardi.
   *
   * Sahifaning oxirgi 2000 belgisiga qaraymiz — suhbatning eng pastki,
   * ya'ni eng yangi qismi.
   */
  function detectQuestion() {
    const body = (document.body?.innerText || '');
    const tail = body.slice(-2000).toLowerCase();

    for (const phrase of QUESTION_PHRASES) {
      const idx = tail.lastIndexOf(phrase.toLowerCase());
      if (idx >= 0) {
        // Atrofidagi matnni ham qaytaramiz — logda ko'rinsin
        const around = tail.slice(Math.max(0, idx - 80), idx + 160).replace(/\s+/g, ' ').trim();
        return { asking: true, phrase, context: around };
      }
    }
    return { asking: false };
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

  function normalizePrompt(text) {
    return String(text || '').normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]+/gu, '');
  }

  function countPromptMessages(text) {
    const needle = normalizePrompt(text);
    if (!needle || !document.body) return 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('textarea, input, [contenteditable]:not([contenteditable="false"])')) continue;
      parts.push(node.nodeValue || '');
    }
    const haystack = normalizePrompt(parts.join(''));
    let count = 0, offset = 0;
    while ((offset = haystack.indexOf(needle, offset)) !== -1) { count++; offset += needle.length; }
    return count;
  }

  function setInputValue(el, text) {
    el.focus();

    if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
        // Native editing first so React/Lexical editors see the change.
        document.execCommand('insertText', false, text);
      } catch {}
      const normalize = (value) => value.replace(/\s+/g, ' ').trim();
      if (normalize(el.innerText || el.textContent || '') !== normalize(text)) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    const proto = el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, text);
    else el.value = text;

    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findSubmitButton(inputEl) {
    if (isFlowGenerating()) return null;

    const forbidden = [
      'остановить',
      'stop',
      'cancel',
      'отмена',
      'новый проект',
      'new project',
      'корзина',
      'свернуть',
      'add',
      'добавить',
      'прикрепить',
    ];

    // Only a clearly labelled submit control near the prompt is safe. Do not
    // guess the rightmost button: it may change model or consume credits.
    let parent = inputEl?.parentElement;
    for (let depth = 0; depth < 6 && parent; depth++, parent = parent.parentElement) {
      const buttons = parent.querySelectorAll('button:not([disabled]), [role="button"]:not([aria-disabled="true"])');
      for (const btn of buttons) {
        if (!isVisible(btn)) continue;
        const label = `${btn.innerText || btn.textContent || ''} ${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`.trim().toLowerCase();
        if (forbidden.some((f) => label.includes(f))) continue;
        if (SUBMIT_BUTTON_PHRASES.some((phrase) => label.includes(phrase.toLowerCase()))) return btn;
        if (btn.getAttribute('type') === 'submit') return btn;
      }
    }

    return null;
  }

  // Flow sahifasida generatsiya natijalaridan tashqari ham rasmlar bor:
  // bosh sahifa/yangi loyiha bannerlari, namunaviy (masalan, kigiz klaviatura)
  // rasmlar, ikonkalar. Ular «yangi rasm» deb olinib, saytga noto'g'ri rasm
  // saqlanardi. NurAuto faqat 16:9 rasm so'raydi, shuning uchun faqat
  // yuklangan, kengligi ≥ 320 px va nisbati ~16:9 bo'lgan, statik bo'lmagan
  // rasmlarni olamiz.
  const MIN_RATIO = 1.45, MAX_RATIO = 2.1;
  function isStaticAsset(src) {
    if (/^data:/i.test(src)) return true;
    let decoded = src;
    try { decoded = decodeURIComponent(src); } catch {}
    return /\/_next\/static\/|gstatic\.com|\/static\/|\.svg(?:[?#]|$)|\/icons?\//i.test(decoded);
  }
  function isGeneratedResultImage(img, src) {
    if (!src || isStaticAsset(src)) return false;
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) return false;
    if (img.naturalWidth < 320) return false;
    const ratio = img.naturalWidth / img.naturalHeight;
    if (ratio < MIN_RATIO || ratio > MAX_RATIO) return false;
    // Ikonka/avatar sifatida juda kichik ko'rsatilgan rasm natija emas
    const rect = img.getBoundingClientRect();
    if (rect.width && rect.width < 120) return false;
    return true;
  }

  function getGeneratedImageUrls() {
    const urls = [];
    const imgs = document.querySelectorAll('img[src]');
    for (const img of imgs) {
      const src = img.currentSrc || img.src || img.getAttribute('src');
      if (isGeneratedResultImage(img, src) && !urls.includes(src)) urls.push(src);
    }
    return urls;
  }

  // Flow har rasmdan oldin uning raqamini yozadi ("#06"). Rasmni DOM'da
  // o'zidan oldingi eng yaqin raqamga bog'laymiz, shunda sayt rasmni
  // kelish tartibi bo'yicha emas, aynan o'z kadriga qo'yadi. Bir matn
  // bo'lagida bir nechta raqam bo'lsa (bizning promptimiz yoki "#01 #02"),
  // ishonchsiz — belgi qo'yilmaydi. Har raqam faqat bitta rasmga beriladi.
  const LABEL_RE = /#\s?(\d{1,3})(?!\d)/g;
  function getImageLabels(into = {}) {
    if (!document.body) return into;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let pending = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.nodeValue || '';
        if (!text.includes('#')) continue;
        const parent = node.parentElement;
        if (parent && (parent.closest('textarea, [contenteditable="true"], script, style'))) continue;
        const nums = [...text.matchAll(LABEL_RE)].map((m) => Number(m[1]));
        // Uzun matn (bizning sahna promptimiz) belgi emas
        if (text.trim().length > 120) pending = 0;
        else if (nums.length === 1 && nums[0] >= 1) pending = nums[0];
        else if (nums.length > 1) pending = 0;
        continue;
      }
      if (node.tagName !== 'IMG' || !pending) continue;
      const src = node.currentSrc || node.src || node.getAttribute('src');
      if (!isGeneratedResultImage(node, src)) continue;
      if (!(src in into)) into[src] = pending;
      pending = 0;
    }
    return into;
  }

  // ── Yashirin natijalarni ochish va to'liq yig'ish ──
  //
  // Flow oxirgi partiyani suhbat panelida yig'ib ko'rsatadi: 6 ta miniatyura
  // va «Показать все» tugmasi (7-rasm DOM'da yo'q). Chap galereya esa
  // virtual ro'yxat: ekrandan tashqaridagi rasmlar DOM'dan olib tashlanadi.
  // Oddiy snapshot faqat ko'rinayotganlarini ko'radi, shuning uchun oxirgi
  // partiya saytga kelmay qolardi. Bu yerda faqat KO'RISH tugmalari bosiladi
  // va aylantiriladi — hech qanday prompt yoki generatsiya yuborilmaydi.
  const SHOW_ALL_PHRASES = [
    'показать все', 'показать всё', 'показать еще', 'показать ещё',
    'show all', 'see all', 'view all', 'show more',
    'hammasini ko‘rsatish', "hammasini ko'rsatish", 'barchasini ko‘rsatish', "barchasini ko'rsatish",
  ];
  let openedOverlay = false;

  function expandCollapsedResults() {
    let clicked = 0;
    const dialogsBefore = document.querySelectorAll('[role="dialog"], dialog[open]').length;
    for (const el of document.querySelectorAll('button, [role="button"], a')) {
      if (!isVisible(el) || el.dataset.nurautoExpanded === '1') continue;
      const label = `${el.innerText || el.textContent || ''} ${el.getAttribute('aria-label') || ''}`.replace(/\s+/g, ' ').trim().toLowerCase();
      if (!label || label.length > 40) continue;
      if (!SHOW_ALL_PHRASES.some((p) => label === p || label.startsWith(p))) continue;
      el.dataset.nurautoExpanded = '1';
      simulateClick(el);
      clicked++;
    }
    return { clicked, dialogsBefore };
  }

  function closeOwnOverlay() {
    if (!openedOverlay) return;
    openedOverlay = false;
    try { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); } catch {}
  }

  function scrollableImageContainers() {
    const out = [];
    for (const el of document.querySelectorAll('div, main, section, ul')) {
      if (el.scrollHeight <= el.clientHeight + 80 || el.clientHeight < 150) continue;
      const oy = getComputedStyle(el).overflowY;
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      if (!el.querySelector('img')) continue;
      // Ichma-ich konteynerlardan faqat eng tashqisini olamiz
      if (out.some((o) => o.contains(el))) continue;
      out.push(el);
    }
    return out.slice(0, 4);
  }

  // Foydalanuvchi sahifani o'zi aylantirayotgan/bosayotgan bo'lsa, biz
  // galereyani aylantirmaymiz — aks holda sahifa qo'lidan "tortib olinadi".
  let lastUserInputAt = 0;
  for (const ev of ['wheel', 'mousedown', 'keydown', 'touchstart', 'touchmove']) {
    window.addEventListener(ev, (e) => { if (e.isTrusted) lastUserInputAt = Date.now(); }, { capture: true, passive: true });
  }
  const userIsActive = () => Date.now() - lastUserInputAt < 10000;

  // Flow chatidagi xato javoblari ("Что-то пошло не так. Повторите попытку.").
  // Har bir xato alohida xabar bo'lgani uchun sonini sanaymiz: son oshsa —
  // yangi xato keldi.
  const CHAT_FAILURE_RE = /что-то пошло не так|something went wrong|failed to generate|generation failed|could not generate|не удалось создать|ошибка генерации/gi;
  function countFailures() {
    const text = document.body?.innerText || '';
    const m = text.match(CHAT_FAILURE_RE);
    return m ? m.length : 0;
  }

  async function collectAllImageUrls() {
    const seen = [];
    const labels = {};
    const add = () => { for (const u of getGeneratedImageUrls()) if (!seen.includes(u)) seen.push(u); getImageLabels(labels); };
    add();

    const { clicked, dialogsBefore } = expandCollapsedResults();
    if (clicked) {
      await sleep(1200);
      if (document.querySelectorAll('[role="dialog"], dialog[open]').length > dialogsBefore) openedOverlay = true;
      add();
    }

    // Aylantirish faqat foydalanuvchi sahifaga tegmayotganda; u tegsa darhol
    // to'xtaymiz va joyini qaytaramiz.
    if (userIsActive()) return { urls: seen, labels };
    for (const box of scrollableImageContainers()) {
      const original = box.scrollTop;
      const step = Math.max(200, Math.floor(box.clientHeight * 0.8));
      try {
        for (let top = 0, i = 0; i < 80; i++, top += step) {
          if (userIsActive()) break;
          box.scrollTop = top;
          await sleep(250);
          add();
          if (top >= box.scrollHeight - box.clientHeight) break;
        }
      } finally {
        if (!userIsActive()) box.scrollTop = original;
      }
      if (userIsActive()) break;
      await sleep(150);
    }
    return { urls: seen, labels };
  }

  function imageMime(bytes) {
    if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n, i) => bytes[i] === n)) return 'image/png';
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if (bytes.length >= 6 && String.fromCharCode(...bytes.slice(0, 6)).match(/^GIF8[79]a$/)) return 'image/gif';
    if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
    return null;
  }

  async function fetchAsBase64(src) {
    const res = await fetch(src, { credentials: 'include', redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('Media yuklanmadi');
    const blob = await res.blob();
    if (!blob.size || blob.size > 15 * 1024 * 1024) throw new Error('Rasm hajmi noto‘g‘ri');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mimeType = imageMime(bytes);
    if (!mimeType) throw new Error('Rasm formati qo‘llanmaydi');
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { base64: btoa(binary), mimeType, size: blob.size };
  }

  // If the displayed image is already decoded, canvas can sometimes recover
  // it when a second fetch is blocked. Cross-origin tainted canvases throw;
  // in that case the worker may try the exact URL with host permission.
  function readVisibleImage(src) {
    const img = [...document.querySelectorAll('img[src]')].find(el => (el.currentSrc || el.src || el.getAttribute('src')) === src);
    if (!img?.complete || !img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 25000000) throw new Error('Rasm mavjud emas');
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas ishlamaydi');
    ctx.drawImage(img, 0, 0);
    const data = canvas.toDataURL('image/png');
    if (!data.startsWith('data:image/png;base64,') || data.length > 21 * 1024 * 1024) throw new Error('Rasm hajmi noto‘g‘ri');
    return { base64: data.slice('data:image/png;base64,'.length), mimeType: 'image/png' };
  }

  // Googleusercontent va storage.googleapis.com CORS sarlavhasini beradi:
  // rasmni crossOrigin bilan qayta yuklab, canvas'dan o'qish mumkin.
  function loadCorsImage(src) {
    return new Promise((resolve, reject) => {
      if (!/^https:/i.test(src)) { reject(new Error('CORS rasm emas')); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      const timer = setTimeout(() => reject(new Error('Rasm vaqtida yuklanmadi')), 20000);
      img.onload = () => {
        clearTimeout(timer);
        try {
          if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 25000000) throw new Error('Rasm o‘lchami noto‘g‘ri');
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas ishlamaydi');
          ctx.drawImage(img, 0, 0);
          const data = canvas.toDataURL('image/png');
          if (!data.startsWith('data:image/png;base64,') || data.length > 21 * 1024 * 1024) throw new Error('Rasm hajmi noto‘g‘ri');
          resolve({ base64: data.slice('data:image/png;base64,'.length), mimeType: 'image/png' });
        } catch (err) { reject(err); }
      };
      img.onerror = () => { clearTimeout(timer); reject(new Error('CORS rasm yuklanmadi')); };
      img.src = src;
    });
  }

  // Tartib: to'g'ridan-to'g'ri fetch → sahifadagi tayyor rasm (canvas) →
  // CORS bilan qayta yuklash. Hammasi o'xshamasa, background o'zi (host
  // ruxsati bilan, CORS'siz) urinib ko'radi.
  async function recoverImage(src) {
    try { return await fetchAsBase64(src); } catch {}
    try { return readVisibleImage(src); } catch {}
    return loadCorsImage(src);
  }

  /** Sozlash har loyihada bir marta bajariladi */
  let configuredWorkspace = null;

  async function sendChatPrompt(text, cfg) {
    closeOwnOverlay();
    const ensured = await ensureProjectWorkspace(20000);
    const input = ensured.input;
    if (!input) {
      return { ok: false, error: 'Prompt maydoni topilmadi' };
    }

    // Yangi loyiha ochilgan bo'lsa model va chiqish sonini qayta qo'yamiz
    const mark = location.pathname + location.search;
    if (configuredWorkspace !== mark) {
      configuredWorkspace = mark;
      try {
        await configureFlow(cfg);
      } catch (err) {
        console.warn('[NurAuto] Flow sozlanmadi:', err?.message || err);
      }
    }
    if (isFlowGenerating()) {
      return { ok: false, busy: true, error: 'Flow band' };
    }

    // Exclude older identical messages before inserting or clicking.
    const beforeMessages = countPromptMessages(text);
    const messageAppeared = () => countPromptMessages(text) > beforeMessages;
    setInputValue(input, text);
    await sleep(600);

    if (isFlowGenerating() || messageAppeared()) {
      return { ok: true };
    }

    const readInput = () => input.isContentEditable ? (input.innerText || input.textContent || '') : input.value || '';
    if (normalizePrompt(readInput()) !== normalizePrompt(text) && normalizePrompt(input.textContent || '') !== normalizePrompt(text)) {
      return { ok: false, error: 'Prompt maydonga to‘liq kiritilmadi. Flow oynasini tekshiring.' };
    }
    const btn = findSubmitButton(input);
    const baselineUrls = getGeneratedImageUrls();
    if (!btn && isFlowGenerating()) return { ok: false, busy: true, error: 'Flow band; Flow oynasini tekshiring.' };
    try {
      if (btn) {
        simulateClick(btn);
      } else {
        // Some Flow chat layouts expose an unlabelled icon instead of a
        // recognizable button. Send Enter to the verified editor once, just as
        // the mobile bridge does. A synthetic Enter may not be accepted by
        // every editor; an unconfirmed send must never be retried blindly.
        input.focus();
        input.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
          bubbles: true, cancelable: true,
        }));
      }
    } catch (err) {
      // A handler may throw after processing the event. It is unsafe to assume
      // the send failed or to submit a second time.
      return { ok: false, clicked: true, error: err?.message || 'Yuborish tasdiqlanmadi' };
    }
    // Exactly one submission attempt; never retry an unconfirmed send.
    for (let i = 0; i < 20; i++) {
      await sleep(250);
      if (isFlowGenerating() || messageAppeared() || normalizePrompt(readInput()) !== normalizePrompt(text) || getGeneratedImageUrls().some((url) => !baselineUrls.includes(url))) {
        return { ok: true, urls: baselineUrls };
      }
    }
    // A click happened. Do not send again: the background must keep watching
    // the pre-send snapshot for a late Flow result rather than declaring failure.
    return { ok: false, clicked: true, error: 'Yuborish tasdiqlanmadi; Flow natijasi kutilmoqda.' };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    if (msg?.type === 'FLOW_PING') {
      respond({
        ok: true,
        ready: Boolean(findOne('promptInput') || findNewProjectButton()),
        hasInput: Boolean(findOne('promptInput')),
        hasNewProjectBtn: Boolean(findNewProjectButton()),
        generating: isFlowGenerating(),
        url: location.href,
      });
      return false;
    }

    if (msg?.type === 'FLOW_ENSURE_PROJECT') {
      ensureProjectWorkspace(msg.timeoutMs || 20000)
        .then((res) => respond({ ok: res.ok, clickedNewProject: res.clickedNewProject, url: location.href }))
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    if (msg?.type === 'FLOW_SNAPSHOT_URLS') {
      respond({
        ok: true,
        urls: getGeneratedImageUrls(),
        labels: getImageLabels(),
        generating: isFlowGenerating(),
        question: detectQuestion(),
        failures: countFailures(),
      });
      return false;
    }

    if (msg?.type === 'FLOW_DEEP_SNAPSHOT') {
      collectAllImageUrls()
        .then(({ urls, labels }) => respond({ ok: true, urls, labels, generating: isFlowGenerating(), question: detectQuestion(), failures: countFailures() }))
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    if (msg?.type === 'FLOW_SEND_TEXT') {
      sendChatPrompt(msg.text, msg.flowConfig)
        .then(respond)
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    // Sozlamalarni qo'lda qayta qo'yish (popup'dan tekshirish uchun)
    if (msg?.type === 'FLOW_CONFIGURE') {
      configuredWorkspace = null;
      configureFlow(msg.flowConfig)
        .then((report) => respond({ ok: true, report }))
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    if (msg?.type === 'FLOW_FETCH_IMAGE') {
      recoverImage(msg.src)
        .then((data) => respond({ ok: true, ...data }))
        .catch((err) => respond({ ok: false, error: err?.message || String(err) }));
      return true;
    }

    return false;
  });

  console.log('[NurAuto] Flow agent v1.7.0 yuklandi:', location.href);
})();
