/**
 * NurAuto Flow Bridge — orkestrator (v1.3.0).
 *
 * Barcha promptlarni bitta xabarda ("20 tasini birdaniga generatsiya qil va davom et")
 * yuboradi, 20 talik limitdan so'ng avtomatik "Next (8 tadan davom et)" yuborib,
 * tayyor rasmlarni oqim tarzida NurAuto sahifasiga qaytaradi.
 */

const FLOW_URL = 'https://labs.google/fx/ru/tools/flow';
const FLOW_MATCH = ['https://flow.google.com/*', 'https://labs.google/*'];

const jobs = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findFlowTabs() {
  const tabs = await chrome.tabs.query({ url: FLOW_MATCH });
  return tabs.filter((t) => t.id !== undefined);
}

function waitForTabReady(tabId, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;

    const check = async () => {
      if (Date.now() > deadline) { resolve(false); return; }
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === 'complete') {
          await sleep(2500);
          resolve(true);
          return;
        }
      } catch {
        resolve(false);
        return;
      }
      setTimeout(check, 600);
    };

    check();
  });
}

async function pingTab(tabId, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: 'FLOW_PING' });
      if (res?.ok) return true;
    } catch {}
    await sleep(1500);
  }
  return false;
}

async function ensureProjectOnTab(tabId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, {
        type: 'FLOW_ENSURE_PROJECT',
        timeoutMs: 18000,
      });
      if (res?.ok) return true;
    } catch {
      await waitForTabReady(tabId, 20000);
    }
    await sleep(1500);
  }
  return false;
}

async function ensureSingleFlowTab() {
  let tabs = await findFlowTabs();
  if (tabs.length === 0) {
    const created = await chrome.tabs.create({ url: FLOW_URL, active: true });
    await waitForTabReady(created.id);
    tabs = [created];
  } else {
    try {
      await chrome.tabs.update(tabs[0].id, { active: true });
    } catch {}
  }

  const tab = tabs[0];
  if (await pingTab(tab.id)) {
    await ensureProjectOnTab(tab.id);
    return tab;
  }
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

function buildMasterBatchPrompt(items, customMasterPrompt, cfg) {
  const batch = Number(cfg?.batchSize ?? 20);
  const fallback = Number(cfg?.fallbackBatchSize ?? 8);
  if (typeof customMasterPrompt === 'string' && customMasterPrompt.trim()) {
    return customMasterPrompt.trim();
  }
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
    'I am making a history explainer video. Generate the images below ONE BY ONE, as separate images, in order. Do not combine them and do not skip any.',
    '',
    'STYLE for EVERY image (keep it identical across all images): flat 2D vector cartoon illustration, simple expressive characters with big heads and thick black outlines, educational history explainer style, slightly humorous, clean simple backgrounds, muted earthy palette (olive, brown, slate blue, sand) with bright red and yellow accents, 16:9 landscape, no text, no watermark, no gore.',
    '',
    `Before each image write only its number (e.g. "#06"). Generate them ${batch} at a time and keep going on your own. If you reach a limit and cannot do ${batch}, continue with ${fallback} at a time instead — just tell me and carry on.`,
    '',
    lines.join('\n\n'),
  ].join('\n');
}

// Retry a read, never a generation. Only the exact image URL already observed
// on the Flow tab is eligible; do not follow redirects or expose signed URLs.
function allowedMediaUrl(src) {
  try {
    const url = new URL(src);
    const host = url.hostname.toLowerCase();
    return typeof src === 'string' && src.length <= 8192 && url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') &&
      (host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com') || host === 'flow.google.com' || host.endsWith('.flow.google.com') || host === 'labs.google' || host.endsWith('.labs.google'));
  } catch { return false; }
}
function imageMime(bytes) {
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n, i) => bytes[i] === n)) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.length >= 6 && String.fromCharCode(...bytes.slice(0, 6)).match(/^GIF8[79]a$/)) return 'image/gif';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}
async function fetchObservedImage(src) {
  if (!allowedMediaUrl(src)) return null;
  try {
    const res = await fetch(src, { credentials: 'include', redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!res.ok || !res.body || Number(res.headers.get('content-length') || 0) > 15 * 1024 * 1024) return null;
    const reader = res.body.getReader();
    const chunks = []; let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 15 * 1024 * 1024) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    if (!total) return null;
    const bytes = new Uint8Array(total); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const mimeType = imageMime(bytes);
    if (!mimeType) return null;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { ok: true, base64: btoa(binary), mimeType };
  } catch { return null; }
}

async function runJob(jobId, items, emit, customMasterPrompt) {
  const state = { cancelled: false };
  jobs.set(jobId, state);

  // Flow sozlamalari: model (kredit yemaydigan Nano Banana Lite), bir
  // promptdan nechta rasm va to'plam hajmi. Popup orqali o'zgartiriladi.
  // Birinchi emit'dan OLDIN o'qiladi, aks holda ishlatilishi e'londan
  // oldin kelib qolardi.
  const stored = await chrome.storage.local.get('settings');
  const flowConfig = {
    modelMatch: (stored.settings?.flowModel
      ? [String(stored.settings.flowModel).toLowerCase()]
      : ['nano banana lite', 'nano banana']),
    outputsPerPrompt: Number(stored.settings?.outputsPerPrompt ?? 20),
    batchSize: Number(stored.settings?.batchSize ?? 20),
    fallbackBatchSize: Number(stored.settings?.fallbackBatchSize ?? 8),
    // Flow savol berganda yuboriladigan tasdiq. selectors.js faqat
    // content script'ga yuklanadi, shuning uchun bu yerda alohida turadi.
    affirmativeReply: String(stored.settings?.affirmativeReply || 'yes, continue'),
  };

  const total = items.length;
  emit({
    type: 'PROGRESS',
    done: 0,
    total,
    batchSize: flowConfig.batchSize,
    message: `Flow va "+ Новый проект" tayyorlanmoqda (${total} ta prompt)...`,
  });

  const tab = await ensureSingleFlowTab();
  if (!tab) {
    emit({
      type: 'ERROR',
      error: "Flow tabi ochilmadi yoki tizimga kirilmagan. flow.google.com'ga kirib, qayta urinib ko'ring.",
    });
    jobs.delete(jobId);
    return;
  }

  // Snapshot baseline URLs before sending master prompt
  const snapRes = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
  if (!snapRes?.ok || !Array.isArray(snapRes.urls)) {
    emit({ type: 'ERROR', error: 'Flow rasmlari holatini aniqlab bo‘lmadi. Prompt yuborilmadi; Flow sahifasini yangilang.' });
    jobs.delete(jobId);
    return;
  }
  const baselineSet = new Set(snapRes.urls);
  const capturedSet = new Set();
  let capturedCount = 0;
  const fetchFailures = new Map();
  let lastProgressAt = Date.now();
  let capturedAtLastContinue = 0;

  // Send 1 combined Master Template (#01..#NN + "After every 6 images, stop and wait until I write 'continue'")
  const masterPrompt = buildMasterBatchPrompt(items, customMasterPrompt, flowConfig);
  const sendRes = await chrome.tabs
    .sendMessage(tab.id, { type: 'FLOW_SEND_TEXT', text: masterPrompt, flowConfig })
    .catch((err) => ({ ok: false, clicked: true, error: err?.message }));

  if (!sendRes?.ok && !sendRes?.clicked) {
    emit({
      type: 'ERROR',
      error: sendRes?.error || 'Master promptni yuborib bo\'lmadi',
    });
    jobs.delete(jobId);
    return;
  }

  let batchesSent = 1;
  let lastSentAt = Date.now();
  const maxBatches = Math.ceil(total / 4) + 5;

  emit({
    type: 'PROGRESS',
    done: 0,
    total,
    batchSize: flowConfig.batchSize,
    message: sendRes?.ok
      ? `#01..#${String(total).padStart(2, '0')} shablon yuborildi (har 6 ta rasmdan keyin avto "continue")...`
      : 'Yuborish tasdiqlanmadi; Flow natijasi qayta yubormasdan kutilmoqda...',
  });

  while (capturedCount < total && !state.cancelled) {
    await sleep(2200);
    if (state.cancelled) break;
    if (Date.now() - lastProgressAt > (stored.settings?.itemTimeoutMs || 180000)) {
      emit({ type: 'ERROR', error: 'Flow natijasi kutilgan vaqtda kelmadi. Flow oynasini tekshiring; qayta yuborishdan oldin bor rasmlarni saqlang.' });
      jobs.delete(jobId);
      return;
    }

    const status = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (!status?.ok) continue;

    // Stream any newly generated images
    for (const src of status.urls || []) {
      if (baselineSet.has(src) || capturedSet.has(src)) continue;
      const targetItem = items[capturedCount];
      if (!targetItem) break;

      let imgRes = await chrome.tabs
        .sendMessage(tab.id, { type: 'FLOW_FETCH_IMAGE', src })
        .catch(() => null);

      if (!imgRes?.ok || !imgRes.base64) imgRes = await fetchObservedImage(src);
      if (!imgRes?.ok || !imgRes.base64) {
        const failures = (fetchFailures.get(src) || 0) + 1;
        fetchFailures.set(src, failures);
        if (failures >= 3) {
          emit({ type: 'ERROR', error: 'Flow rasmni olib bo‘lmadi. Flow oynasida tayyor rasmni yuklab olib, shu loyihadagi Rasm yuklash tugmasi bilan qo‘shing. Yangi so‘rov yuborilmadi.' });
          jobs.delete(jobId);
          return;
        }
        break; // Preserve prompt order; retry this exact URL next poll.
      }
      capturedSet.add(src);
      capturedCount++;
      lastProgressAt = Date.now();
      {
        emit({
          type: 'ITEM',
          id: targetItem.id,
          mimeType: imgRes.mimeType || 'image/png',
          base64: imgRes.base64,
          isVideo: false,
        });
      }

      emit({
        type: 'PROGRESS',
        done: Math.min(capturedCount, total),
        total,
        batchSize: flowConfig.batchSize,
        message: `#${String(Math.min(capturedCount, total)).padStart(2, '0')} rasm tayyor (${Math.min(capturedCount, total)}/${total})`,
      });
    }

    if (capturedCount >= total) break;

    const msSinceLastSend = Date.now() - lastSentAt;
    if (status.generating || msSinceLastSend < 12000) {
      continue;
    }

    // Wait 3.5s and verify Flow really paused after 6 images waiting for "continue"
    await sleep(3500);
    const recheck = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (!recheck?.ok || recheck.generating) continue;

    if (batchesSent >= maxBatches) break;

    // Flow limitga yetganda o'zi savol beradi ("8 tadan davom etaymi?")
    // va javob kutib to'xtaydi. Shuni tanib, tasdiq yuboramiz; aks holda
    // "continue" savolga javob bo'lmay, generatsiya qotib qolardi.
    const asking = recheck.question?.asking;
    // Never repeatedly submit blindly while Flow is idle. A continuation is
    // allowed only after new results or an explicit question, and only once
    // until another result arrives.
    if (capturedCount === capturedAtLastContinue || (!asking && capturedCount - capturedAtLastContinue < 6)) continue;
    const replyText = asking ? flowConfig.affirmativeReply : 'continue';

    const nextRes = await chrome.tabs
      .sendMessage(tab.id, { type: 'FLOW_SEND_TEXT', text: replyText })
      .catch(() => ({ ok: false, clicked: true }));

    // Keep watching even if continuation failed: Flow may already be working
    // or the user may continue it manually. Never retry until a new image arrives.
    batchesSent++;
    capturedAtLastContinue = capturedCount;
    lastProgressAt = Date.now();
    lastSentAt = Date.now();
    emit({
      type: 'PROGRESS',
      done: capturedCount,
      total,
      batchSize: flowConfig.batchSize,
      message: !nextRes?.ok
        ? 'Davom ettirish tasdiqlanmadi. Flow oynasini tekshiring; yangi rasmlar kuzatilmoqda, qayta yuborilmaydi.'
        : asking
        ? `Flow so'radi — "${replyText}" yuborildi (${capturedCount}/${total})`
        : `Davom etish yuborildi (${capturedCount}/${total})...`,
    });

    if (asking) {
      console.log('[NurAuto] Flow savoli:', recheck.question.context);
    }
  }

  jobs.delete(jobId);
  emit({
    type: 'DONE',
    stats: { done: capturedCount, total, cancelled: state.cancelled },
  });
}

// User-initiated, read-only recovery: no project creation, prompt or click.
// Previously failed legacy jobs have no trustworthy provenance, so candidates
// are never attached automatically; the user must choose the right one.
async function recoverVisibleImages(jobId, emit) {
  const state = { cancelled: false }; jobs.set(jobId, state);
  try {
    const tabs = (await findFlowTabs()).filter(tab => {
      try {
        const url = new URL(tab.url);
        return url.protocol === 'https:' && (url.hostname === 'flow.google.com' || (url.hostname === 'labs.google' && /^\/fx\/(?:[^/]+\/)?tools\/flow(?:\/|$)/.test(url.pathname)));
      } catch { return false; }
    });
    if (tabs.length !== 1) { emit({ type: 'RECOVERY_ERROR', error: tabs.length ? 'Faqat kerakli bitta Flow tabini ochiq qoldiring.' : 'Flow tabini oching va mavjud rasmingizni ko‘rsating.' }); return; }
    const tab = tabs[0];
    const snap = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (!snap?.ok || !Array.isArray(snap.urls)) { emit({ type: 'RECOVERY_ERROR', error: 'Flow oynasiga ulanib bo‘lmadi. Flow Bridge v1.4.5 ni yoqing.' }); return; }
    const sources = [...new Set(snap.urls.filter(src => {
      if (typeof src !== 'string' || src.length > 8192) return false;
      if (allowedMediaUrl(src)) return true;
      try { return src.startsWith('blob:') && allowedMediaUrl(new URL(src).origin + '/'); } catch { return false; }
    }))].slice(-6).reverse();
    let count = 0, chars = 0;
    for (const src of sources) {
      if (state.cancelled) break;
      let result = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_FETCH_IMAGE', src }).catch(() => null);
      if (!result?.ok || !result.base64) result = await fetchObservedImage(src);
      if (state.cancelled) break;
      if (!result?.ok || !result.base64 || !/^image\/(png|jpeg|webp|gif)$/i.test(result.mimeType || '') || result.base64.length > 15 * 1024 * 1024 * 4 / 3 + 8) continue;
      chars += result.base64.length;
      if (chars > 24 * 1024 * 1024) break;
      count++;
      emit({ type: 'RECOVERY_ITEM', id: String(count), base64: result.base64, mimeType: result.mimeType });
    }
    emit({ type: 'RECOVERY_DONE', count, cancelled: state.cancelled });
  } catch { emit({ type: 'RECOVERY_ERROR', error: 'Flow rasmlari o‘qilmadi. Flow oynasidagi rasmni tekshiring.' }); }
  finally { jobs.delete(jobId); }
}
function trustedRecoverySender(port) {
  try {
    const url = new URL(port.sender?.url || '');
    return url.protocol === 'https:' && url.hostname === 'nurautoklentga.vercel.app' && !url.username && !url.password && (!url.port || url.port === '443');
  } catch { return false; }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'nurauto') return;

  port.onMessage.addListener(async (msg) => {
    if (msg?.type === 'PING') {
      port.postMessage({ type: 'PONG', version: chrome.runtime.getManifest().version });
      return;
    }

    if (msg?.type === 'CANCEL') {
      const state = jobs.get(msg.jobId);
      if (state) state.cancelled = true;
      return;
    }

    if (msg?.type === 'RECOVER_IMAGES') {
      const jobId = msg.jobId;
      if (typeof jobId !== 'string' || !/^recover-[a-zA-Z0-9-]{1,100}$/.test(jobId) || !trustedRecoverySender(port)) return;
      const emit = payload => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      await recoverVisibleImages(jobId, emit);
      return;
    }

    if (msg?.type === 'START') {
      const { jobId, items, masterPrompt } = msg;
      if (!Array.isArray(items) || items.length === 0) {
        port.postMessage({ type: 'ERROR', jobId, error: "Promptlar bo'sh" });
        return;
      }

      const emit = (payload) => {
        try {
          port.postMessage({ ...payload, jobId });
        } catch {}
      };

      try {
        await runJob(jobId, items, emit, masterPrompt);
      } catch (err) {
        emit({ type: 'ERROR', error: err?.message || String(err) });
      }
    }
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (msg?.type === 'POPUP_STATUS' || msg?.type === 'GET_STATUS') {
    (async () => {
      const tabs = await findFlowTabs();
      const settings = await chrome.storage.local.get('settings');
      respond({
        flowTabs: tabs.length,
        activeJobs: jobs.size,
        settings: { batchSize: 20, fallbackBatchSize: 8, concurrency: 1, itemTimeoutMs: 180000, outputsPerPrompt: 20, ...(settings.settings || {}) },
        version: chrome.runtime.getManifest().version,
      });
    })();
    return true;
  }

  if (msg?.type === 'SAVE_SETTINGS') {
    chrome.storage.local.set({ settings: msg.settings || {} }).then(() => respond({ ok: true }))
      .catch((err) => respond({ ok: false, error: String(err) }));
    return true;
  }

  if (msg?.type === 'OPEN_FLOW') {
    chrome.tabs.create({ url: FLOW_URL, active: true });
    respond({ ok: true });
    return false;
  }

  return false;
});
