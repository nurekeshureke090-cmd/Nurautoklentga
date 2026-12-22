/**
 * NurAuto Flow Bridge — orkestrator (v1.9.0).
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
    `Before each image write only its number (e.g. "#06") and keep the numbers exactly as given here, even if you retry or skip one. Generate them ${batch} at a time and keep going on your own. If you reach a limit and cannot do ${batch}, continue with ${fallback} at a time instead — just tell me and carry on.`,
    '',
    lines.join('\n\n'),
  ].join('\n');
}

// Flow chatda "Что-то пошло не так" qaytarganda qolgan rasmlarni qayta
// so'raymiz: ko'r-ko'rona "next/continue" emas, aniq raqamlar va promptlar
// bilan, kichikroq partiyada (Flow og'ir so'rovda ko'proq yiqiladi).
function buildRetryPrompt(items, filled, cfg) {
  const missing = items.map((_, i) => i).filter((i) => !filled[i]);
  if (!missing.length) return '';
  if (items.length === 1) return String(items[0].prompt || '').trim();
  const fallback = Math.max(1, Number(cfg?.fallbackBatchSize ?? 8));
  const chunk = missing.slice(0, fallback);
  const num = (i) => String(i + 1).padStart(2, '0');
  const lines = chunk.map((i) => {
    const raw = String(items[i].prompt || '').trim();
    if (/^#\d+\b/.test(raw)) return raw;
    return `#${num(i)} ${cleanSceneText(raw) || raw}`;
  });
  return [
    `The previous request failed. These images are still missing: ${missing.map((i) => '#' + num(i)).join(', ')}. Generate them ONE BY ONE in the same style as before, ${chunk.length} now, then keep going in order. Before each image write only its number.`,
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
      (host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com') || host === 'flow.google.com' || host.endsWith('.flow.google.com') || host === 'labs.google' || host.endsWith('.labs.google') ||
        // Flow media manzillari (…/media.getMediaUrlRedirect?name=…) imzolangan
        // storage.googleapis.com havolasiga yo'naltiradi.
        host === 'storage.googleapis.com' || host.endsWith('.storage.googleapis.com'));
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
    // Flow rasm manzili ko'pincha yo'naltirish (302/307) qaytaradi. Avval
    // redirect: 'error' edi — shuning uchun rasm hech qachon o'qilmasdi.
    // Endi yo'naltirishga ruxsat bor, lekin yakuniy manzil ham ruxsat
    // etilgan Google xostida bo'lishi shart.
    const res = await fetch(src, { credentials: 'include', redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (res.url && !allowedMediaUrl(res.url)) return null;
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

// ── Takror va holatni boshqarish ──
//
// Bir rasm galereyada ham, suhbat panelida ham turishi mumkin; manzili
// o'lcham parametri bilan farq qilsa ham bir xil rasm. URL kaliti va
// baytlar xeshi bilan bir rasm ikki marta sanalmaydi.
function canonicalMediaKey(src) {
  try {
    const url = new URL(src);
    if (url.protocol === 'blob:') return src;
    for (const k of ['w', 'h', 'width', 'height', 'size', 'sz', 's']) url.searchParams.delete(k);
    url.pathname = url.pathname.replace(/=[swh]\d+[^/]*$/i, '');
    return url.origin + url.pathname + (url.search || '');
  } catch { return String(src); }
}

async function sha256Text(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Ish holati chrome.storage'da saqlanadi: ish uzilsa ham keyin «qolgan
// rasmlarni olish» qaysi rasmlar eski (baseline) va qaysilari olinganini
// biladi. Faqat oxirgi 3 ta ish saqlanadi.
const JOB_STATE_KEY = 'flowJobStates';
async function saveJobState(jobId, data) {
  try {
    const stored = (await chrome.storage.local.get(JOB_STATE_KEY))[JOB_STATE_KEY] || {};
    stored[jobId] = { ...data, updatedAt: Date.now() };
    const keep = Object.entries(stored).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)).slice(0, 3);
    await chrome.storage.local.set({ [JOB_STATE_KEY]: Object.fromEntries(keep) });
  } catch (err) { console.warn('[NurAuto] Ish holati saqlanmadi:', err?.message || err); }
}
async function findJobStateFor(ids) {
  const stored = (await chrome.storage.local.get(JOB_STATE_KEY))[JOB_STATE_KEY] || {};
  return Object.values(stored)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .find((s) => Array.isArray(s.itemIds) && ids.every((id) => s.itemIds.includes(id))) || null;
}

// Ikkinchi himoya: o'qilgan rasm 16:9 ga yaqin bo'lmasa (Flow'ning namunaviy
// yoki UI rasmi), uni natija deb qabul qilmaymiz.
async function looksLikeResult(base64) {
  if (typeof createImageBitmap !== 'function') return true;
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes]));
    const ok = bmp.width >= 320 && bmp.width / bmp.height >= 1.45 && bmp.width / bmp.height <= 2.1;
    bmp.close?.();
    return ok;
  } catch { return true; }
}

// Bir rasmning galereya va suhbatdagi nusxalari turli o'lchamda bo'ladi —
// sha256 farq qiladi. 64-bitli dHash bilan "ko'rinishi bir xil" rasmni
// tanib, ikkinchi nusxa boshqa kadr o'rniga tushib qolishining oldini olamiz.
async function visualHash(base64) {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes]));
    const canvas = new OffscreenCanvas(9, 8);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0, 9, 8);
    bmp.close?.();
    const d = ctx.getImageData(0, 0, 9, 8).data;
    const gray = (x, y) => { const i = (y * 9 + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; };
    let bits = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray(x, y) > gray(x + 1, y) ? '1' : '0';
    return bits;
  } catch { return null; }
}
function sameVisual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > 5) return false;
  return true;
}

async function readFlowImage(tabId, src) {
  let res = await chrome.tabs.sendMessage(tabId, { type: 'FLOW_FETCH_IMAGE', src }).catch(() => null);
  if (!res?.ok || !res.base64) res = await fetchObservedImage(src);
  if (!res?.ok || !res.base64) return null;
  if (!(await looksLikeResult(res.base64))) return { ok: false, notResult: true };
  return res;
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
  // Kutish vaqti faqat Flow HECH NARSA qilmayotgan paytga hisoblanadi.
  // Eski 180 s chegarasi sekin modelda (Nano Banana 2.1) oxirgi partiya
  // tayyor bo'lguncha tugab qolardi — rasmlar Flow'da bor, saytda yo'q.
  const idleTimeoutMs = Math.max(Number(stored.settings?.itemTimeoutMs) || 0, 300000);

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

  // Yuborishdan oldin Flow'dagi BARCHA mavjud rasmlar (galereyani aylantirib)
  // baseline bo'ladi, aks holda eski rasm yangi deb olinib qolishi mumkin.
  const snapRes = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_DEEP_SNAPSHOT' }).catch(() => null)
    || await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
  if (!snapRes?.ok || !Array.isArray(snapRes.urls)) {
    emit({ type: 'ERROR', error: 'Flow rasmlari holatini aniqlab bo‘lmadi. Prompt yuborilmadi; Flow sahifasini yangilang.' });
    jobs.delete(jobId);
    return;
  }
  const baselineKeys = new Set(snapRes.urls.map(canonicalMediaKey));
  const capturedKeys = new Set();
  const capturedHashes = new Set();
  let capturedCount = 0;
  // Qaysi kadr (#NN) olingan: Flow natijani raqam bilan belgilasa, rasm
  // aynan o'sha kadrga tushadi; belgisiz rasm birinchi bo'sh kadrga.
  const filled = new Array(total).fill(false);
  const visualHashes = [];
  const firstMissing = () => filled.indexOf(false);
  const fetchFailures = new Map();
  const unreadableKeys = new Set();
  let lastProgressAt = Date.now();
  let capturedAtLastContinue = 0;
  let lastDeepSweepAt = 0;
  // Flow chat xatolari: yuborishdan oldingi soni — eski xatolar hisobga kirmaydi.
  let failuresSeen = Number(snapRes.failures) || 0;
  let failureStreak = 0;
  let capturedAtLastFailure = 0;
  const maxFlowRetries = 3;
  const retryBaseMs = Math.max(Number(stored.settings?.flowRetryBaseMs) || 0, 30000);
  const persist = () => saveJobState(jobId, {
    itemIds: items.map((i) => i.id),
    baseline: [...baselineKeys],
    captured: [...capturedKeys],
    hashes: [...capturedHashes],
    capturedCount,
    filled: filled.map((f, i) => (f ? items[i].id : null)).filter(Boolean),
    total,
  });
  await persist();

  // Yangi rasmlarni olib, tartib bo'yicha keyingi promptga biriktiradi.
  // true qaytarsa — o'qib bo'lmaydigan rasm sababli ish to'xtatildi.
  async function ingest(urls, labels) {
    let changed = false;
    const labelOf = (src) => {
      const n = Number(labels && labels[src]);
      return Number.isInteger(n) && n >= 1 && n <= total ? n : 0;
    };
    // Raqamli rasmlar birinchi: ular aniq o'z kadriga tushadi.
    const ordered = [...(urls || [])].sort((a, b) => (labelOf(a) ? 0 : 1) - (labelOf(b) ? 0 : 1));
    for (const src of ordered) {
      if (capturedCount >= total || state.cancelled) break;
      const key = canonicalMediaKey(src);
      if (baselineKeys.has(key) || capturedKeys.has(key) || unreadableKeys.has(key)) continue;
      const label = labelOf(src);
      if (label && filled[label - 1]) { capturedKeys.add(key); continue; } // shu kadrning boshqa nusxasi
      if (firstMissing() < 0) break;

      const imgRes = await readFlowImage(tab.id, src);
      if (imgRes?.notResult) { baselineKeys.add(key); continue; } // Flow UI/namunaviy rasm
      if (!imgRes?.ok) {
        const failures = (fetchFailures.get(key) || 0) + 1;
        fetchFailures.set(key, failures);
        // Bitta rasmli ish (masalan, miniatyura): Flow bir rasmni galereyada
        // ham, suhbat panelida ham boshqa manzil bilan ko'rsatadi. Biri
        // o'qilmasa, tartib buzilmaydi — keyingi nusxasini sinaymiz.
        if (total === 1) {
          if (failures >= 2) unreadableKeys.add(key);
          emit({ type: 'PROGRESS', done: 0, total, message: `Flow’da yangi rasm topildi, o‘qilmoqda (${failures}-urinish)…` });
          continue;
        }
        if (failures >= 3) {
          if (changed) await persist();
          emit({ type: 'ERROR', error: 'Flow rasmni olib bo‘lmadi. Flow oynasida tayyor rasmni yuklab olib, shu loyihadagi Rasm yuklash tugmasi bilan qo‘shing. Yangi so‘rov yuborilmadi.' });
          return true;
        }
        if (label) continue; // raqamli rasm tartibni buzmaydi — keyingi so'rovda qayta
        break; // Preserve prompt order; retry this exact URL next poll.
      }
      capturedKeys.add(key);
      changed = true;
      const hash = await sha256Text(imgRes.base64);
      if (capturedHashes.has(hash)) continue; // Bir rasm boshqa manzilda
      const vh = await visualHash(imgRes.base64);
      if (vh && visualHashes.some((h) => sameVisual(h, vh))) continue; // boshqa o'lchamdagi nusxa
      const slot = label ? label - 1 : firstMissing();
      if (slot < 0 || filled[slot]) continue;
      capturedHashes.add(hash);
      if (vh) visualHashes.push(vh);
      filled[slot] = true;
      capturedCount++;
      lastProgressAt = Date.now();
      const targetItem = items[slot];
      emit({
        type: 'ITEM',
        id: targetItem.id,
        mimeType: imgRes.mimeType || 'image/png',
        base64: imgRes.base64,
        isVideo: false,
      });
      emit({
        type: 'PROGRESS',
        done: Math.min(capturedCount, total),
        total,
        batchSize: flowConfig.batchSize,
        message: `#${String(slot + 1).padStart(2, '0')} rasm tayyor (${Math.min(capturedCount, total)}/${total})`,
      });
    }
    if (changed) await persist();
    return false;
  }

  async function deepSweep() {
    lastDeepSweepAt = Date.now();
    const deep = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_DEEP_SNAPSHOT' }).catch(() => null);
    if (deep?.ok) return { stopped: await ingest(deep.urls, deep.labels), deep };
    return { stopped: false, deep: null };
  }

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

    const status = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (status?.ok && status.generating) lastProgressAt = Date.now();

    if (Date.now() - lastProgressAt > idleTimeoutMs) {
      // Oxirgi imkoniyat: yig'ilgan/virtual natijalarni ochib qayta qaraymiz
      const { stopped } = await deepSweep();
      if (stopped) { jobs.delete(jobId); return; }
      if (capturedCount >= total) break;
      if (Date.now() - lastProgressAt > idleTimeoutMs) {
        if (unreadableKeys.size && !capturedCount) {
          emit({ type: 'ERROR', error: 'Flow rasmni yaratdi, lekin kengaytma uni o‘qiy olmadi. Studio’dagi «Flow’dan mavjud rasmlarni olish» tugmasini bosing yoki rasmni Flow’dan yuklab olib «Rasm yuklash» bilan qo‘shing.' });
          jobs.delete(jobId);
          return;
        }
        emit({ type: 'ERROR', error: `Flow natijasi kutilgan vaqtda kelmadi (${capturedCount}/${total}). Flow oynasini yopmang: Studio’dagi «Flow’dan qolgan rasmlarni olish» tugmasi qolganlarini yangi so‘rovsiz oladi.` });
        jobs.delete(jobId);
        return;
      }
    }
    if (!status?.ok) continue;

    // Miniatyura: Flow to'xtagan, yangi rasm(lar) bor, lekin birortasi
    // o'qilmadi — 5 daqiqa kutib o'tirmaymiz, chuqur qarab, aniq xato beramiz.
    if (total === 1 && !capturedCount && unreadableKeys.size && !status.generating && Date.now() - lastProgressAt > 30000) {
      const { stopped } = await deepSweep();
      if (stopped) { jobs.delete(jobId); return; }
      if (!capturedCount) {
        const hosts = [...unreadableKeys].map((k) => { try { return new URL(k).hostname; } catch { return 'blob'; } });
        emit({ type: 'ERROR', error: `Flow rasmni yaratdi (${unreadableKeys.size} ta nusxa: ${[...new Set(hosts)].join(', ')}), lekin kengaytma uni o‘qiy olmadi. «Flow’dan mavjud rasmlarni olish» tugmasini bosing yoki rasmni Flow’dan yuklab olib «Rasm yuklash» bilan qo‘shing.` });
        jobs.delete(jobId);
        return;
      }
      break;
    }

    // Stream any newly generated images
    if (await ingest(status.urls, status.labels)) { jobs.delete(jobId); return; }
    if (capturedCount >= total) break;

    const msSinceLastSend = Date.now() - lastSentAt;
    if (status.generating || msSinceLastSend < 12000) {
      continue;
    }

    // Wait 3.5s and verify Flow really paused after 6 images waiting for "continue"
    await sleep(3500);
    const recheck = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (!recheck?.ok || recheck.generating) continue;

    // Flow chatda xato chiqdimi ("Что-то пошло не так. Повторите попытку.")?
    const failNow = Number(recheck.failures) || 0;
    if (failNow > failuresSeen) {
      failuresSeen = failNow;
      if (capturedCount > capturedAtLastFailure) failureStreak = 0;
      failureStreak++;
      capturedAtLastFailure = capturedCount;
      const progressText = `${capturedCount}/${total}`;
      if (failureStreak > maxFlowRetries) {
        emit({ type: 'ERROR', error: `Flow ketma-ket ${maxFlowRetries + 1} marta «Что-то пошло не так» xatosini berdi (${progressText} rasm olindi). Kengaytma to‘xtadi, Flow’ga boshqa yubormaydi. Bir necha daqiqa kutib, Studio’da qayta boshlang; Flow’da chiqib qolgan rasmlarni «Flow’dan qolgan rasmlarni olish» tugmasi oladi.` });
        jobs.delete(jobId);
        return;
      }
      const waitMs = retryBaseMs * failureStreak;
      emit({
        type: 'PROGRESS', done: capturedCount, total, batchSize: flowConfig.batchSize,
        message: `Flow xato berdi («Что-то пошло не так»). ${Math.round(waitMs / 1000)} soniya kutib, qolgan rasmlar qayta so‘raladi (urinish ${failureStreak}/${maxFlowRetries}, ${progressText}).`,
      });
      // Kutish paytida Flow o'zi tiklanib ketsa — qayta yubormaymiz.
      const until = Date.now() + waitMs;
      const before = capturedCount;
      let recovered = false;
      while (Date.now() < until && !state.cancelled) {
        await sleep(2200);
        const snap = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
        if (!snap?.ok) continue;
        if (await ingest(snap.urls, snap.labels)) { jobs.delete(jobId); return; }
        if (snap.generating || capturedCount > before) { recovered = true; break; }
      }
      if (state.cancelled || capturedCount >= total) break;
      lastProgressAt = Date.now();
      if (recovered) continue;
      const retryText = buildRetryPrompt(items, filled, flowConfig);
      await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SEND_TEXT', text: retryText }).catch(() => null);
      batchesSent++;
      capturedAtLastContinue = capturedCount;
      lastSentAt = Date.now();
      lastProgressAt = Date.now();
      continue;
    }

    // Flow to'xtagan, lekin yangi rasm ko'rinmadi: oxirgi partiya "Показать все"
    // ortida yoki virtual galereyada qolgan bo'lishi mumkin. Sahifani tez-tez
    // aylantirib foydalanuvchiga xalaqit bermaslik uchun — eng ko'pi 90 s da bir.
    if (capturedCount - capturedAtLastContinue < 6 && Date.now() - lastDeepSweepAt > 90000 && Date.now() - lastProgressAt > 20000) {
      const { stopped } = await deepSweep();
      if (stopped) { jobs.delete(jobId); return; }
      if (capturedCount >= total) break;
    }

    if (batchesSent >= maxBatches) continue;

    // Flow limitga yetganda o'zi savol beradi ("8 tadan davom etaymi?")
    // va javob kutib to'xtaydi. Shuni tanib, tasdiq yuboramiz; aks holda
    // "continue" savolga javob bo'lmay, generatsiya qotib qolardi.
    const asking = recheck.question?.asking;
    // Never repeatedly submit blindly while Flow is idle. A continuation is
    // allowed only after new results or an explicit question, and only once
    // until another result arrives. A short batch (fewer than 6) is continued
    // after Flow has stayed idle for 45 s.
    const newSinceContinue = capturedCount - capturedAtLastContinue;
    if (newSinceContinue <= 0) continue;
    if (!asking && newSinceContinue < 6 && Date.now() - lastProgressAt < 45000) continue;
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

// «Qolgan rasmlarni olish»: Flow'ga hech narsa yubormaydi. Ochiq Flow
// oynasidagi barcha natijalarni (yig'ilgan va galereyadagi) o'qib, saytda
// yo'q rasmlarni yetishmayotgan kadrlarga tartib bilan biriktiradi.
// Saytdagi mavjud rasmlar xeshi (knownHashes) bilan solishtiriladi; ish
// holati saqlangan bo'lsa, ishdan oldingi eski rasmlar ham chiqarib tashlanadi.
async function resumeJob(jobId, missingIds, knownHashes, emit) {
  const state = { cancelled: false }; jobs.set(jobId, state);
  try {
    const tabs = await findFlowTabs();
    if (tabs.length !== 1) { emit({ type: 'ERROR', error: tabs.length ? 'Faqat shu ishning bitta Flow oynasini ochiq qoldiring.' : 'Flow oynasi ochiq emas. Shu ish rasmlari turgan Flow loyihasini oching.' }); return; }
    const tab = tabs[0];
    const saved = await findJobStateFor(missingIds);
    const excludeKeys = new Set([...(saved?.baseline || []), ...(saved?.captured || [])]);
    const excludeHashes = new Set([...(saved?.hashes || []), ...knownHashes]);

    emit({ type: 'PROGRESS', done: 0, total: missingIds.length, message: 'Flow oynasidagi barcha natijalar ko‘rib chiqilmoqda (yangi so‘rov yuborilmaydi)…' });
    const deep = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_DEEP_SNAPSHOT' }).catch(() => null);
    if (!deep?.ok || !Array.isArray(deep.urls)) { emit({ type: 'ERROR', error: 'Flow oynasiga ulanib bo‘lmadi. Kengaytmani yangilab, Flow sahifasini qayta oching.' }); return; }

    const candidates = [];
    const seenKeys = new Set();
    const seenHashes = new Set();
    for (const src of deep.urls) {
      if (state.cancelled) return;
      const key = canonicalMediaKey(src);
      if (excludeKeys.has(key) || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const img = await readFlowImage(tab.id, src);
      if (!img?.ok) continue;
      const hash = await sha256Text(img.base64);
      if (excludeHashes.has(hash) || seenHashes.has(hash)) continue;
      seenHashes.add(hash);
      const vh = await visualHash(img.base64);
      if (vh && candidates.some((c) => sameVisual(c.vh, vh))) continue;
      candidates.push({ img, hash, vh, label: Number(deep.labels?.[src]) || 0 });
      if (candidates.length > missingIds.length) break;
    }

    // Ish holati yo'q bo'lsa (eski kengaytma bilan boshlangan ish), Flow
    // loyihasida boshqa ishlarning rasmlari ham bo'lishi mumkin. Faqat
    // nomzodlar soni yetishmayotganlar soniga AYNAN teng bo'lsagina olamiz.
    if (!saved && candidates.length !== missingIds.length) {
      emit({ type: 'ERROR', error: candidates.length > missingIds.length
        ? `Flow oynasida bu ishga tegishli bo‘lmagan rasmlar ham bor (${missingIds.length} ta kerak). Yetishmayotgan rasmlarni Flow’dan saqlab, qo‘lda qo‘shing.`
        : `Flow oynasida faqat ${candidates.length} ta yangi rasm topildi (${missingIds.length} ta kerak). Flow’dagi «Показать все» ni ochib, qayta urinib ko‘ring.` });
      return;
    }

    // Flow raqami (#NN) bo'lsa — aynan o'sha kadrga, qolganlari tartib bilan.
    const assigned = new Map();
    const used = new Set();
    if (saved?.itemIds) {
      candidates.forEach((c, i) => {
        const id = c.label ? saved.itemIds[c.label - 1] : null;
        if (id && missingIds.includes(id) && ![...assigned.values()].includes(id)) { assigned.set(i, id); used.add(i); }
      });
    }
    const freeIds = missingIds.filter((id) => ![...assigned.values()].includes(id));
    candidates.forEach((_, i) => { if (!used.has(i) && freeIds.length) assigned.set(i, freeIds.shift()); });
    let count = 0;
    for (const [i, id] of assigned) {
      if (state.cancelled) return;
      const { img } = candidates[i];
      emit({ type: 'ITEM', id, mimeType: img.mimeType || 'image/png', base64: img.base64, isVideo: false });
      count++;
      emit({ type: 'PROGRESS', done: count, total: missingIds.length, message: `Qolgan rasm olindi (${count}/${missingIds.length})` });
    }
    emit({ type: 'DONE', stats: { done: count, total: missingIds.length, cancelled: state.cancelled } });
  } catch (err) {
    emit({ type: 'ERROR', error: err?.message || 'Flow rasmlari o‘qilmadi.' });
  } finally { jobs.delete(jobId); }
}

// Read-only review: candidates are never assigned to a scene without the user's confirmation.
// Site hashes are authoritative: a worker may have captured an image before the site saved it.
async function reviewMissingImages(jobId, knownHashes, emit, offset = 0) {
  const state = { cancelled: false }; jobs.set(jobId, state);
  try {
    const tabs = await findFlowTabs();
    if (tabs.length !== 1) { emit({ type: 'ERROR', error: tabs.length ? 'Faqat shu ishning bitta Flow oynasini ochiq qoldiring.' : 'Rasmlaringiz turgan Flow loyihasini oching.' }); return; }
    const tab = tabs[0];
    emit({ type: 'PROGRESS', message: 'Flow rasmlari ko‘rilmoqda. Yangi generatsiya yuborilmaydi…' });
    const deep = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_DEEP_SNAPSHOT' }).catch(() => null);
    if (!deep?.ok || !Array.isArray(deep.urls)) throw new Error('Flow sahifasini yangilang va qayta urinib ko‘ring.');
    const excluded = new Set(knownHashes), keys = new Set(), hashes = new Set();
    let count = 0, scanned = 0, eligible = 0;
    for (const src of deep.urls) {
      if (state.cancelled) break;
      const key = canonicalMediaKey(src);
      if (keys.has(key)) continue;
      keys.add(key); scanned++;
      if (scanned % 5 === 0) emit({ type: 'PROGRESS', message: `${scanned} ta manba tekshirildi, ${count} ta nomzod topildi.` });
      const img = await readFlowImage(tab.id, src);
      if (!img?.ok) continue;
      const hash = await sha256Text(img.base64);
      if (excluded.has(hash) || hashes.has(hash)) continue;
      hashes.add(hash); eligible++;
      if (eligible <= offset) continue;
      count++;
      const rawLabel = Number(deep.labels?.[src]);
      emit({ type: 'CANDIDATE', id: String(count), label: Number.isInteger(rawLabel) && rawLabel > 0 && rawLabel <= 500 ? rawLabel : 0, mimeType: img.mimeType || 'image/png', base64: img.base64 });
      emit({ type: 'PROGRESS', message: `${scanned} ta manba tekshirildi, ${count} ta nomzod topildi.` });
      if (count >= 12) break;
    }
    emit({ type: 'DONE', stats: { done: count, truncated: count >= 12, cancelled: state.cancelled } });
  } catch (err) { emit({ type: 'ERROR', error: err?.message || 'Flow rasmlari o‘qilmadi.' }); }
  finally { jobs.delete(jobId); }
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
    // Suhbat panelidagi va galereyadagi (virtual ro'yxat) rasmlarni ham ko'ramiz.
    const snap = await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_DEEP_SNAPSHOT' }).catch(() => null)
      || await chrome.tabs.sendMessage(tab.id, { type: 'FLOW_SNAPSHOT_URLS' }).catch(() => null);
    if (!snap?.ok || !Array.isArray(snap.urls)) { emit({ type: 'RECOVERY_ERROR', error: 'Flow oynasiga ulanib bo‘lmadi. Flow Bridge kengaytmasini yangilab, Flow sahifasini qayta oching.' }); return; }
    const sources = [...new Set(snap.urls.filter(src => {
      if (typeof src !== 'string' || src.length > 8192) return false;
      if (allowedMediaUrl(src)) return true;
      try { return src.startsWith('blob:') && allowedMediaUrl(new URL(src).origin + '/'); } catch { return false; }
    }))].slice(-12).reverse();
    let count = 0, chars = 0;
    const seenHashes = new Set();
    for (const src of sources) {
      if (count >= 6) break;
      if (state.cancelled) break;
      const result = await readFlowImage(tab.id, src);
      if (state.cancelled) break;
      if (!result?.ok || !result.base64 || !/^image\/(png|jpeg|webp|gif)$/i.test(result.mimeType || '') || result.base64.length > 15 * 1024 * 1024 * 4 / 3 + 8) continue;
      chars += result.base64.length;
      if (chars > 24 * 1024 * 1024) break;
      const hash = await sha256Text(result.base64);
      if (seenHashes.has(hash)) continue; // galereya va suhbatdagi bir xil rasm
      seenHashes.add(hash);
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

// ---------- Google AI Studio "Generate speech" (v1.8.0) ----------
const AISTUDIO_URL = 'https://aistudio.google.com/generate-speech';
const AISTUDIO_VOICES = ['Bodi','Zephyr','Puck','Charon','Kore','Fenrir','Leda','Orus','Aoede','Callirrhoe','Autonoe','Enceladus','Iapetus','Umbriel','Algieba','Despina','Erinome','Algenib','Rasalgethi','Laomedeia','Achernar','Alnilam','Schedar','Gacrux','Pulcherrima','Achird','Zubenelgenubi','Vindemiatrix','Sadachbia','Sadaltager','Sulafat'];

function trustedSiteSender(port) {
  try {
    const url = new URL(port.sender?.url || '');
    if (url.username || url.password) return false;
    if (url.protocol === 'http:' && url.hostname === 'localhost') return true;
    return url.protocol === 'https:' && /^nurautoklentga(-[a-z0-9-]+)?\.vercel\.app$/.test(url.hostname) && (!url.port || url.port === '443');
  } catch { return false; }
}

async function pingAiStudio(tabId) {
  for (let i = 0; i < 8; i++) {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'AISTUDIO_PING' }).catch(() => null);
    if (res?.ok) return true;
    if (i === 2) await chrome.scripting.executeScript({ target: { tabId }, files: ['aistudio-agent.js'] }).catch(() => null);
    await sleep(1200);
  }
  return false;
}

async function ensureAiStudioTab() {
  const tabs = (await chrome.tabs.query({ url: ['https://aistudio.google.com/*'] })).filter((t) => t.id !== undefined);
  let tab = tabs.find((t) => (t.url || '').includes('/generate-speech')) || tabs[0];
  if (!tab) {
    tab = await chrome.tabs.create({ url: AISTUDIO_URL, active: true });
    await waitForTabReady(tab.id, 60000);
  } else {
    await chrome.tabs.update(tab.id, { active: true, ...((tab.url || '').includes('/generate-speech') ? {} : { url: AISTUDIO_URL }) });
    await waitForTabReady(tab.id, 60000);
  }
  if (!(await pingAiStudio(tab.id))) throw new Error('AI Studio sahifasiga ulanib bo‘lmadi. aistudio.google.com/generate-speech ni oching va Google hisobingiz bilan kiring.');
  return tab;
}

// Isolated background mode: never navigates, activates or closes a user's AI Studio tab.
async function createBackgroundAiStudioTab() {
  const win = await chrome.windows.create({ url: AISTUDIO_URL, focused: false, state: 'minimized', type: 'normal' });
  const tab = win.tabs?.[0];
  if (!tab?.id) throw new Error('AI Studio uchun alohida oyna ochilmadi.');
  await waitForTabReady(tab.id, 60000);
  if (!(await pingAiStudio(tab.id))) throw new Error('AI Studio fonda ochilmadi. Google hisobiga kirganingizni tekshiring.');
  return tab;
}
let ttsInProgress = false;

async function runTtsJob(jobId, items, voice, style, emit, returnTabId, background = false) {
  const state = { cancelled: false };
  jobs.set(jobId, state);
  try {
    emit({ type: 'TTS_PROGRESS', done: 0, total: items.length, message: 'Google AI Studio ochilmoqda…' });
    const tab = background ? await createBackgroundAiStudioTab() : await ensureAiStudioTab();
    let done = 0;
    for (const item of items) {
      if (state.cancelled) break;
      let tries = 0;
      for (;;) {
        emit({ type: 'TTS_PROGRESS', done, total: items.length, message: `AI Studio ovoz yaratmoqda: ${done + 1}/${items.length}…` });
        const res = await chrome.tabs.sendMessage(tab.id, { type: 'AISTUDIO_SPEAK', text: item.text, style, voice }).catch((e) => ({ ok: false, error: e?.message || 'AI Studio tabi javob bermadi' }));
        if (res?.ok && res.base64) {
          emit({ type: 'TTS_ITEM', id: item.id, base64: res.base64, mimeType: res.mimeType || 'audio/wav', voiceSelected: res.voiceSelected !== false });
          break;
        }
        if (res?.quota && tries < 3 && !state.cancelled) {
          tries++;
          emit({ type: 'TTS_PROGRESS', done, total: items.length, message: `AI Studio limiti: ${60 * tries} soniya kutilmoqda…` });
          await sleep(60000 * tries);
          continue;
        }
        throw new Error(res?.error || 'AI Studio ovoz bermadi.');
      }
      done++;
    }
    emit({ type: 'TTS_DONE', done, total: items.length, cancelled: state.cancelled });
  } catch (err) {
    emit({ type: 'TTS_ERROR', error: err?.message || String(err) });
  } finally {
    jobs.delete(jobId);
    if (!background && returnTabId !== undefined) chrome.tabs.update(returnTabId, { active: true }).catch(() => null);
  }
}

// ---------- Pavo AI video (v1.9.0): mijozga ko'rinmas, minimallashgan oynada ----------
const PAVO_URL = 'https://app.pavo-ai.work/';
const PAVO_MATCH = ['https://app.pavo-ai.work/*', 'https://*.pavo-ai.work/*'];
const PAVO_MAX_ATTEMPTS = 3;
const PAVO_POLL_MS = 5000;

async function pingPavo(tabId) {
  for (let i = 0; i < 8; i++) {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'PAVO_PING' }).catch(() => null);
    if (res?.ok) return res;
    if (i === 2) await chrome.scripting.executeScript({ target: { tabId }, files: ['pavo-agent.js'] }).catch(() => null);
    await sleep(1200);
  }
  return null;
}

/** Reuse a Pavo tab if there is one (never activated); otherwise open a minimized, unfocused window. */
async function ensurePavoHiddenTab() {
  const existing = (await chrome.tabs.query({ url: PAVO_MATCH })).filter((t) => t.id !== undefined);
  let tabId;
  let createdWindowId;
  if (existing.length) {
    tabId = existing[0].id;
  } else {
    let win;
    try {
      win = await chrome.windows.create({ url: PAVO_URL, focused: false, state: 'minimized' });
    } catch {
      win = await chrome.windows.create({ url: PAVO_URL, focused: false, type: 'normal', left: -2000, top: 0, width: 800, height: 600 });
      await chrome.windows.update(win.id, { state: 'minimized' }).catch(() => null);
    }
    createdWindowId = win.id;
    tabId = win.tabs?.[0]?.id;
    if (tabId === undefined) tabId = (await chrome.tabs.query({ windowId: win.id }))[0]?.id;
  }
  if (tabId === undefined) throw new Error('Pavo AI oynasi ochilmadi.');
  await chrome.tabs.update(tabId, { autoDiscardable: false, muted: true }).catch(() => null);
  await waitForTabReady(tabId, 60000);
  return { tabId, createdWindowId };
}

// For an explicitly isolated hook job never reuse another Pavo tab or close the result window.
async function createIsolatedPavoTab() {
  const win = await chrome.windows.create({ url: PAVO_URL, focused: false, state: 'minimized', type: 'normal' });
  const tabId = win.tabs?.[0]?.id;
  if (tabId === undefined) throw new Error('Pavo AI uchun alohida oyna ochilmadi.');
  await waitForTabReady(tabId, 60000);
  return { tabId, createdWindowId: win.id };
}

/** The ONLY moment Pavo becomes visible: the user has to sign in. */
async function showPavoLogin(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    await chrome.windows.update(tab.windowId, { state: 'normal', focused: true });
    await chrome.tabs.update(tabId, { active: true });
  } catch {}
}

async function fetchPavoVideo(tabId, url, blob) {
  if (!blob) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length >= 20000 && buf.length <= 60 * 1024 * 1024) {
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        return { base64: btoa(bin), mimeType: res.headers.get('content-type')?.startsWith('video/') ? res.headers.get('content-type') : 'video/mp4' };
      }
    } catch {}
  }
  const res = await chrome.tabs.sendMessage(tabId, { type: 'PAVO_FETCH', url });
  if (!res?.base64) throw new Error(res?.error || 'Video yuklab olinmadi.');
  return { base64: res.base64, mimeType: res.mimeType || 'video/mp4' };
}

async function runPavoJob(jobId, items, opts, emit) {
  const state = { cancelled: false };
  jobs.set(jobId, state);
  const timeoutMs = Math.min(900000, Math.max(60000, Number(opts?.itemTimeoutMs) || 420000));
  const total = items.length;
  let okCount = 0, failedCount = 0, createdWindowId, loginShown = false;
  emit({ type: 'PAVO_ACCEPTED', total });
  try {
    emit({ type: 'PAVO_PROGRESS', done: 0, total, attempt: 0, message: 'Pavo AI fonda ochilmoqda…' });
    const hidden = opts.isolate ? await createIsolatedPavoTab() : await ensurePavoHiddenTab();
    const tabId = hidden.tabId;
    createdWindowId = hidden.createdWindowId;
    const loginStop = async () => {
      loginShown = true;
      await showPavoLogin(tabId);
      emit({ type: 'PAVO_ERROR', login: true, error: 'Pavo AI’ga bir marta kiring (ochilgan oynada), so‘ng qayta bosing.' });
    };
    let ping = await pingPavo(tabId);
    if (!ping) throw new Error('Pavo AI sahifasiga ulanib bo‘lmadi. app.pavo-ai.work ochilishini tekshiring.');
    if (ping.login) { await loginStop(); return; }

    for (let i = 0; i < total; i++) {
      const item = items[i];
      let lastError = 'Noma’lum xato';
      let success = false;
      for (let attempt = 1; attempt <= (opts.isolate ? 1 : PAVO_MAX_ATTEMPTS); attempt++) {
        if (state.cancelled) { emit({ type: 'PAVO_ERROR', error: 'Bekor qilindi.' }); return; }
        let quota = false;
        await chrome.tabs.sendMessage(tabId, { type: 'PAVO_RESET' }).catch(() => null);
        const sub = await chrome.tabs.sendMessage(tabId, { type: 'PAVO_SUBMIT', prompt: item.prompt, aspect: opts.aspect }).catch((e) => ({ error: e?.message || 'Pavo tabi javob bermadi' }));
        if (sub?.login) { await loginStop(); return; }
        if (!sub?.ok) {
          lastError = sub?.error || 'Pavo promptni qabul qilmadi.';
        } else {
          emit({ type: 'PAVO_PROGRESS', done: i, total, attempt, message: `Pavo AI fonda video yaratmoqda: ${i + 1}/${total}${attempt > 1 ? ` (${attempt}-urinish)` : ''}…` });
          const startedAt = Date.now();
          let lastEmit = startedAt;
          let found = null;
          lastError = `Pavo ${Math.round(timeoutMs / 1000)} soniyada video bermadi.`;
          while (Date.now() - startedAt < timeoutMs) {
            await sleep(PAVO_POLL_MS);
            if (state.cancelled) { emit({ type: 'PAVO_ERROR', error: 'Bekor qilindi.' }); return; }
            const st = await chrome.tabs.sendMessage(tabId, { type: 'PAVO_STATUS' }).catch(() => null);
            if (!st) { lastError = 'Pavo tabi javob bermadi.'; break; }
            if (st.state === 'done') { found = st; break; }
            if (st.state === 'error') {
              if (st.login) { await loginStop(); return; }
              lastError = `Pavo xatosi: ${st.error}`; quota = !!st.quota; break;
            }
            if (st.state === 'idle') { lastError = 'Pavo holati yo‘qoldi (sahifa yangilandi).'; break; }
            if (Date.now() - lastEmit >= 30000) {
              lastEmit = Date.now();
              emit({ type: 'PAVO_PROGRESS', done: i, total, attempt, message: `Pavo AI fonda video yaratmoqda: ${i + 1}/${total} (${Math.round((Date.now() - startedAt) / 1000)} s)…` });
            }
          }
          if (found) {
            try {
              const video = await fetchPavoVideo(tabId, found.url, !!found.blob);
              emit({ type: 'PAVO_ITEM', id: item.id, base64: video.base64, mimeType: video.mimeType });
              okCount++; success = true;
              break;
            } catch (e) {
              lastError = `Video o‘qilmadi: ${e?.message || e}`;
            }
          }
        }
        if (attempt < (opts.isolate ? 1 : PAVO_MAX_ATTEMPTS)) {
          const waitMs = quota ? 60000 * attempt : 15000 * attempt;
          emit({ type: 'PAVO_PROGRESS', done: i, total, attempt, message: `Pavo #${i + 1} bajarilmadi (${lastError}). ${Math.round(waitMs / 1000)} s dan keyin qayta uriniladi (${attempt + 1}/${PAVO_MAX_ATTEMPTS})…` });
          await chrome.tabs.reload(tabId).catch(() => null);
          await waitForTabReady(tabId, 60000);
          const p = await pingPavo(tabId);
          if (p?.login) { await loginStop(); return; }
          await sleep(waitMs);
        }
      }
      if (!success) { failedCount++; emit({ type: 'PAVO_ITEM_FAILED', id: item.id, error: lastError }); }
    }
    emit({ type: 'PAVO_DONE', ok: okCount, failed: failedCount, total });
  } catch (err) {
    emit({ type: 'PAVO_ERROR', error: err?.message || String(err) });
  } finally {
    jobs.delete(jobId);
    if (createdWindowId !== undefined && !loginShown && !opts.isolate) chrome.windows.remove(createdWindowId).catch(() => null);
  }
}


/* ---------- AutoPilot local scheduler ---------- */
const AUTOPILOT_KEY = 'nurautoAutoPilotSchedules';
const AUTOPILOT_RUNS_KEY = 'nurautoAutoPilotRuns';
const AUTOPILOT_ALARM_PREFIX = 'nurauto-autopilot:';

async function getAutoPilotSchedules() {
  const data = await chrome.storage.local.get(AUTOPILOT_KEY);
  return Array.isArray(data[AUTOPILOT_KEY]) ? data[AUTOPILOT_KEY] : [];
}
async function saveAutoPilotSchedules(items) {
  await chrome.storage.local.set({ [AUTOPILOT_KEY]: items });
}
function nextAutoPilotTime(timestamp, repeat) {
  const period = repeat === 'daily' ? 86400000 : repeat === 'weekly' ? 7 * 86400000 : 0;
  if (!period) return null;
  let next = timestamp + period;
  while (next <= Date.now()) next += period;
  return next;
}
async function scheduleAutoPilot(item) {
  await chrome.alarms.clear(AUTOPILOT_ALARM_PREFIX + item.id);
  if (item.enabled && Number.isFinite(item.runAt) && item.runAt > Date.now()) {
    chrome.alarms.create(AUTOPILOT_ALARM_PREFIX + item.id, { when: item.runAt });
  }
}
async function restoreAutoPilotAlarms() {
  const schedules = await getAutoPilotSchedules();
  for (const item of schedules) {
    if (!item.enabled || !Number.isFinite(item.runAt)) continue;
    // A missed one-time alarm is kept due and fired after Chrome starts again.
    const when = item.runAt > Date.now() ? item.runAt : Date.now() + 5000;
    await chrome.alarms.clear(AUTOPILOT_ALARM_PREFIX + item.id);
    chrome.alarms.create(AUTOPILOT_ALARM_PREFIX + item.id, { when });
  }
}
chrome.runtime.onStartup.addListener(() => { void restoreAutoPilotAlarms(); });
chrome.runtime.onInstalled.addListener(() => { void restoreAutoPilotAlarms(); });

async function deliverAutoPilotWake(schedule) {
  const origin = typeof schedule.appOrigin === 'string' && /^https:\/\//.test(schedule.appOrigin) ? schedule.appOrigin : 'https://nurautoklentga.vercel.app';
  const targetUrl = origin + '/dashboard/autopilot?scheduled=' + encodeURIComponent(schedule.id);
  const match = new URL(origin);
  const tabs = await chrome.tabs.query({ url: [`${match.protocol}//${match.host}/dashboard/*`] });
  const activeBefore = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const previousTabId = activeBefore[0]?.id;
  let tab = tabs.find(t => (t.url || '').includes('/dashboard/autopilot'));
  if (!tab) tab = await chrome.tabs.create({ url: targetUrl, active: false });
  else await chrome.tabs.update(tab.id, { url: targetUrl, active: false });
  if (tab.id !== undefined) {
    const runData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
    const runs = runData[AUTOPILOT_RUNS_KEY] || {};
    runs[schedule.id] = { ...(runs[schedule.id] || {}), ...(previousTabId !== undefined && previousTabId !== tab.id ? { previousTabId } : {}), autoPilotTabId: tab.id, updatedAt: Date.now() };
    await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
    // Bridge content script forwards this event to the dashboard after it loads.
    setTimeout(() => chrome.tabs.sendMessage(tab.id, { type: 'AUTOPILOT_DUE', schedule }).catch(() => null), 2500);
  }
}
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(AUTOPILOT_ALARM_PREFIX)) return;
  const id = alarm.name.slice(AUTOPILOT_ALARM_PREFIX.length);
  const schedules = await getAutoPilotSchedules();
  const index = schedules.findIndex(s => s.id === id && s.enabled);
  if (index < 0) return;
  const current = schedules[index];
  const next = nextAutoPilotTime(current.runAt, current.repeat);
  schedules[index] = {
    ...current,
    lastTriggeredAt: Date.now(),
    ...(next ? { runAt: next } : { enabled: false })
  };
  await saveAutoPilotSchedules(schedules);
  const runsData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
  const runs = runsData[AUTOPILOT_RUNS_KEY] || {};
  runs[id] = { ...(runs[id] || {}), status: 'queued', phase: 'queued', message: 'Jadval vaqti keldi; worker ishga tushmoqda.', triggeredAt: schedules[index].lastTriggeredAt, updatedAt: Date.now() };
  await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
  if (next) await scheduleAutoPilot(schedules[index]);
  await deliverAutoPilotWake(schedules[index]);
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'nurauto') return;

  port.onMessage.addListener(async (msg) => {

    if (msg?.type === 'AUTOPILOT_LIST' || msg?.type === 'AUTOPILOT_SAVE' || msg?.type === 'AUTOPILOT_DELETE') {
      if (!trustedSiteSender(port)) return;
      const emit = (payload) => { try { port.postMessage({ ...payload, requestId: msg.requestId }); } catch {} };
      try {
        const items = await getAutoPilotSchedules();
        if (msg.type === 'AUTOPILOT_LIST') {
          const runData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
          emit({ type: 'AUTOPILOT_LIST_RESULT', schedules: items, runs: runData[AUTOPILOT_RUNS_KEY] || {} }); return;
        }
        if (msg.type === 'AUTOPILOT_DELETE') {
          const id = String(msg.id || '');
          await chrome.alarms.clear(AUTOPILOT_ALARM_PREFIX + id);
          await saveAutoPilotSchedules(items.filter(s => s.id !== id));
          const runData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
          const runs = runData[AUTOPILOT_RUNS_KEY] || {}; delete runs[id];
          await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
          emit({ type: 'AUTOPILOT_SAVED', schedules: await getAutoPilotSchedules(), runs });
          return;
        }
        const input = msg.schedule || {};
        const id = typeof input.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(input.id) ? input.id : '';
        const runAt = Number(input.runAt);
        const repeat = ['once', 'daily', 'weekly'].includes(input.repeat) ? input.repeat : 'once';
        const title = typeof input.title === 'string' ? input.title.trim().slice(0, 100) : 'YouTube video';
        if (!id || !Number.isFinite(runAt) || runAt <= Date.now() || runAt > Date.now() + 366 * 86400000) {
          emit({ type: 'AUTOPILOT_ERROR', error: 'Vaqt noto‘g‘ri yoki kelajakdagi 1 yil ichida emas.' }); return;
        }
        const senderUrl = new URL(port.sender?.url || '');
        const raw = input.settings && typeof input.settings === 'object' ? input.settings : {};
        const language = ['uz', 'en', 'ru', 'es'].includes(raw.language) ? raw.language : 'uz';
        const privacyStatus = ['private', 'unlisted', 'public'].includes(raw.privacyStatus) ? raw.privacyStatus : 'private';
        const settings = {
          durationMinutes: Math.max(3, Math.min(60, Math.round(Number(raw.durationMinutes) || 10))),
          language,
          shotsPerPart: Math.max(1, Math.min(8, Math.round(Number(raw.shotsPerPart) || 3))),
          privacyStatus,
          voice: typeof raw.voice === 'string' ? raw.voice.slice(0, 80) : '',
          autoUpload: raw.autoUpload !== false,
        };
        const channelId = typeof input.channelId === 'string' ? input.channelId.slice(0, 100) : '';
        if (!channelId) { emit({ type: 'AUTOPILOT_ERROR', error: 'Jadval uchun YouTube kanal tanlanmagan.' }); return; }
        const entry = { id, title: title || 'YouTube video', runAt, repeat, enabled: true, channelId, settings, appOrigin: senderUrl.origin, updatedAt: Date.now() };
        const nextItems = [...items.filter(s => s.id !== id), entry].slice(-50);
        await saveAutoPilotSchedules(nextItems);
        await scheduleAutoPilot(entry);
        const runData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
        emit({ type: 'AUTOPILOT_SAVED', schedules: nextItems, runs: runData[AUTOPILOT_RUNS_KEY] || {} });
      } catch (error) {
        emit({ type: 'AUTOPILOT_ERROR', error: error?.message || 'Jadval saqlanmadi.' });
      }
      return;
    }

    if (msg?.type === 'AUTOPILOT_FOCUS' || msg?.type === 'AUTOPILOT_RESTORE_FOCUS') {
      if (!trustedSiteSender(port)) return;
      const scheduleId = typeof msg.scheduleId === 'string' ? msg.scheduleId : '';
      const tabId = port.sender?.tab?.id;
      if (!scheduleId || tabId === undefined) return;
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      if (!tab) return;
      if (msg.type === 'AUTOPILOT_FOCUS') {
        try {
          await chrome.windows.update(tab.windowId, { focused: true });
          await chrome.tabs.update(tabId, { active: true });
        } catch {}
        return;
      }
      const activeTabs = await chrome.tabs.query({ active: true, windowId: tab.windowId });
      if (activeTabs[0]?.id !== tabId) return; // Don't steal focus if the user switched tabs.
      const data = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
      const runs = data[AUTOPILOT_RUNS_KEY] || {};
      const previousTabId = runs[scheduleId]?.previousTabId;
      if (Number.isInteger(previousTabId) && previousTabId !== tabId) {
        const previousTab = await chrome.tabs.get(previousTabId).catch(() => null);
        if (previousTab) {
          try {
            await chrome.windows.update(previousTab.windowId, { focused: true });
            await chrome.tabs.update(previousTabId, { active: true });
          } catch {}
        }
      }
      if (runs[scheduleId]) delete runs[scheduleId].previousTabId;
      await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
      return;
    }

    if (msg?.type === 'AUTOPILOT_RETRY') {
      if (!trustedSiteSender(port)) return;
      const id = typeof msg.scheduleId === 'string' ? msg.scheduleId : '';
      if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) return;
      const schedules = await getAutoPilotSchedules();
      const index = schedules.findIndex(item => item.id === id);
      if (index < 0) return;
      const runData = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
      const runs = runData[AUTOPILOT_RUNS_KEY] || {};
      const previous = runs[id];
      if (previous?.phase === 'upload' || previous?.status === 'needs_attention' || previous?.status === 'completed') {
        try { port.postMessage({ type: 'AUTOPILOT_ERROR', error: 'Upload bosqichidan keyin avtomatik qayta boshlash bloklandi. YouTube Studio’da videoni tekshiring.' }); } catch {}
        return;
      }
      const triggeredAt = Date.now();
      schedules[index] = { ...schedules[index], lastTriggeredAt: triggeredAt };
      await saveAutoPilotSchedules(schedules);
      runs[id] = { status: 'queued', phase: 'queued', message: 'Foydalanuvchi qayta ishga tushirdi.', triggeredAt, updatedAt: triggeredAt };
      await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
      await deliverAutoPilotWake(schedules[index]);
      try { port.postMessage({ type: 'AUTOPILOT_SAVED', schedules, runs }); } catch {}
      return;
    }

    if (msg?.type === 'AUTOPILOT_RUN_STATUS') {
      if (!trustedSiteSender(port)) return;
      const scheduleId = typeof msg.scheduleId === 'string' ? msg.scheduleId : '';
      if (!/^[a-zA-Z0-9-]{1,80}$/.test(scheduleId)) return;
      const status = ['queued', 'running', 'completed', 'failed', 'needs_attention'].includes(msg.status) ? msg.status : 'running';
      const phase = typeof msg.phase === 'string' ? msg.phase.slice(0, 40) : 'working';
      const message = typeof msg.message === 'string' ? msg.message.slice(0, 500) : '';
      const uploadUrl = typeof msg.uploadUrl === 'string' && /^https:\/\/www\.youtube\.com\//.test(msg.uploadUrl) ? msg.uploadUrl.slice(0, 500) : '';
      const data = await chrome.storage.local.get(AUTOPILOT_RUNS_KEY);
      const runs = data[AUTOPILOT_RUNS_KEY] || {};
      runs[scheduleId] = { ...(runs[scheduleId] || {}), status, phase, message, ...(uploadUrl ? { uploadUrl } : {}), updatedAt: Date.now() };
      await chrome.storage.local.set({ [AUTOPILOT_RUNS_KEY]: runs });
      try { port.postMessage({ type: 'AUTOPILOT_RUN_UPDATED', scheduleId, run: runs[scheduleId] }); } catch {}
      return;
    }

    if (msg?.type === 'PING') {
      port.postMessage({ type: 'PONG', version: chrome.runtime.getManifest().version });
      return;
    }

    if (msg?.type === 'CANCEL') {
      const state = jobs.get(msg.jobId);
      if (state) state.cancelled = true;
      return;
    }

    if (msg?.type === 'TTS_START') {
      const { jobId, items, voice, style, background } = msg;
      if (typeof jobId !== 'string' || !/^tts-[a-zA-Z0-9-]{1,100}$/.test(jobId)) return;
      const emit = (payload) => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      if (!trustedSiteSender(port)) { emit({ type: 'TTS_ERROR', error: 'Bu sayt AI Studio ko‘prigidan foydalana olmaydi.' }); return; }
      if (!Array.isArray(items) || !items.length || items.length > 300 || items.some((i) => typeof i?.id !== 'string' || i.id.length > 100 || typeof i.text !== 'string' || !i.text.trim() || i.text.length > 6000)) { emit({ type: 'TTS_ERROR', error: 'Ovoz matnlari noto‘g‘ri.' }); return; }
      const safeVoice = AISTUDIO_VOICES.includes(voice) ? voice : '';
      if (!safeVoice) { emit({ type: 'TTS_ERROR', error: 'Tanlangan ovoz qo‘llab-quvvatlanmaydi. Boshqa ovoz avtomatik ishlatilmadi.' }); return; }
      const safeStyle = typeof style === 'string' ? style.slice(0, 600) : '';
      if (ttsInProgress) { emit({ type: 'TTS_ERROR', error: 'Boshqa AI Studio ovoz ishi davom etmoqda. Tugashini kuting.' }); return; }
      ttsInProgress = true;
      try { await runTtsJob(jobId, items, safeVoice, safeStyle, emit, port.sender?.tab?.id, background === true); } finally { ttsInProgress = false; }
      return;
    }

    if (msg?.type === 'PAVO_START') {
      const { jobId, items, aspect, itemTimeoutMs, isolate } = msg;
      if (typeof jobId !== 'string' || !/^pavo-[a-zA-Z0-9-]{1,100}$/.test(jobId)) return;
      const emit = (payload) => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      if (!trustedSiteSender(port)) { emit({ type: 'PAVO_ERROR', error: 'Bu sayt Pavo ko‘prigidan foydalana olmaydi.' }); return; }
      if (!Array.isArray(items) || !items.length || items.length > 40 || items.some((i) => typeof i?.id !== 'string' || i.id.length > 100 || typeof i.prompt !== 'string' || !i.prompt.trim() || i.prompt.length > 2000)) { emit({ type: 'PAVO_ERROR', error: 'Pavo promptlari noto‘g‘ri.' }); return; }
      const safeAspect = ['16:9', '9:16', '1:1'].includes(aspect) ? aspect : '16:9';
      await runPavoJob(jobId, items.map((i) => ({ id: i.id, prompt: i.prompt })), { aspect: safeAspect, itemTimeoutMs, isolate: isolate === true }, emit);
      return;
    }

    if (msg?.type === 'RECOVER_IMAGES') {
      const jobId = msg.jobId;
      if (typeof jobId !== 'string' || !/^recover-[a-zA-Z0-9-]{1,100}$/.test(jobId) || !trustedRecoverySender(port)) return;
      const emit = payload => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      await recoverVisibleImages(jobId, emit);
      return;
    }

    if (msg?.type === 'RESUME_REVIEW') {
      const { jobId, knownHashes, offset } = msg;
      if (typeof jobId !== 'string' || !/^resume-[a-zA-Z0-9-]{1,100}$/.test(jobId) || !trustedRecoverySender(port)) return;
      const hashes = Array.isArray(knownHashes) ? knownHashes.filter((h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)).slice(0, 1000) : [];
      const emit = payload => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      const safeOffset = Number.isInteger(offset) ? Math.min(1000, Math.max(0, offset)) : 0;
      await reviewMissingImages(jobId, hashes, emit, safeOffset);
      return;
    }

    if (msg?.type === 'RESUME') {
      const { jobId, ids, knownHashes } = msg;
      if (typeof jobId !== 'string' || !/^resume-[a-zA-Z0-9-]{1,100}$/.test(jobId) || !trustedRecoverySender(port)) return;
      if (!Array.isArray(ids) || !ids.length || ids.length > 500 || ids.some((id) => typeof id !== 'string')) return;
      const hashes = Array.isArray(knownHashes) ? knownHashes.filter((h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)).slice(0, 1000) : [];
      const emit = (payload) => { try { port.postMessage({ ...payload, jobId }); } catch {} };
      await resumeJob(jobId, ids, hashes, emit);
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
        settings: { batchSize: 20, fallbackBatchSize: 8, concurrency: 1, itemTimeoutMs: 300000, outputsPerPrompt: 20, ...(settings.settings || {}) },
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
