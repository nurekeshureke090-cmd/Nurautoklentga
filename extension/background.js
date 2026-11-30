/**
 * NurAuto Flow Bridge — orkestrator.
 *
 * NurAuto sahifasidan promptlar ro'yxatini oladi, flow.google.com tablarida
 * navbat bilan generatsiya qiladi va natijalarni oqim tarzida qaytaradi.
 *
 * Batch mantiqi: 20 talik rounddan boshlanadi. Flow kredit/limit haqida
 * xabar bersa — 8 talikka tushadi, keyin yarmiga kamayadi (4, 2).
 */

const FLOW_URL = 'https://flow.google.com/';
const FLOW_MATCH = ['https://flow.google.com/*', 'https://labs.google/fx/tools/flow*'];

const DEFAULTS = {
  batchSize: 20,
  fallbackBatchSize: 8,
  minBatchSize: 2,
  concurrency: 3,
  itemTimeoutMs: 180000,
  betweenItemsMs: 1200,
  afterLimitWaitMs: 20000,
};

/** Faol joblar: jobId → { cancelled } */
const jobs = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getSettings() {
  const stored = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(stored.settings || {}) };
}

/** Mavjud Flow tablarini topish */
async function findFlowTabs() {
  const tabs = await chrome.tabs.query({ url: FLOW_MATCH });
  return tabs.filter((t) => t.id !== undefined);
}

/** Kerakli sonda Flow tabini tayyorlash */
async function ensureFlowTabs(count) {
  let tabs = await findFlowTabs();

  while (tabs.length < count) {
    const created = await chrome.tabs.create({ url: FLOW_URL, active: tabs.length === 0 });
    tabs.push(created);
    await waitForTabReady(created.id);
  }

  // Har bir tab agent javob berishini tekshiramiz
  const ready = [];
  for (const tab of tabs.slice(0, count)) {
    if (await pingTab(tab.id)) ready.push(tab);
  }

  return ready;
}

function waitForTabReady(tabId, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;

    const check = async () => {
      if (Date.now() > deadline) { resolve(false); return; }
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === 'complete') {
          // Agent yuklanishi uchun qo'shimcha vaqt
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

async function pingTab(tabId, attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: 'FLOW_PING' });
      if (res?.ok) return true;
    } catch { /* agent hali yuklanmagan */ }
    await sleep(1500);
  }
  return false;
}

/** Bitta elementni bitta tabda generatsiya qilish */
async function generateOnTab(tabId, item, timeoutMs) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, {
      type: 'FLOW_GENERATE',
      item,
      timeoutMs,
    });
    return res || { ok: false, error: 'Agent javob bermadi' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Tab bilan aloqa yo\'q' };
  }
}

/**
 * Asosiy ish: promptlarni roundlarga bo'lib generatsiya qilish.
 * `emit` har bir hodisani NurAuto sahifasiga yuboradi.
 */
async function runJob(jobId, items, emit) {
  const cfg = await getSettings();
  const state = { cancelled: false };
  jobs.set(jobId, state);

  let batchSize = cfg.batchSize;
  let limitHitOnce = false;
  let done = 0;
  const total = items.length;
  const queue = [...items];

  emit({ type: 'PROGRESS', done, total, batchSize, message: `${total} ta prompt — Flow tayyorlanmoqda...` });

  const tabs = await ensureFlowTabs(Math.min(cfg.concurrency, Math.max(1, batchSize)));

  if (tabs.length === 0) {
    emit({ type: 'ERROR', error: 'Flow tabi ochilmadi yoki tizimga kirilmagan. flow.google.com\'ga kirib, qayta urinib ko\'ring.' });
    jobs.delete(jobId);
    return;
  }

  emit({
    type: 'PROGRESS', done, total, batchSize,
    message: `${tabs.length} ta Flow oynasi tayyor — ${batchSize} talik batch boshlanmoqda`,
  });

  while (queue.length > 0 && !state.cancelled) {
    const round = queue.splice(0, batchSize);
    let roundLimited = false;

    // Tab pool: har bir tab navbatdan element oladi
    const pool = round.slice();

    const worker = async (tab) => {
      while (pool.length > 0 && !state.cancelled && !roundLimited) {
        const item = pool.shift();
        if (!item) break;

        const res = await generateOnTab(tab.id, item, cfg.itemTimeoutMs);

        if (res.rateLimited) {
          roundLimited = true;
          // Ishlanmagan elementlarni navbatga qaytaramiz
          queue.unshift(item, ...pool.splice(0));
          return;
        }

        if (res.ok) {
          emit({
            type: 'ITEM', id: item.id,
            mimeType: res.mimeType, base64: res.base64,
            isVideo: Boolean(res.isVideo),
          });
        } else {
          emit({ type: 'ITEM_ERROR', id: item.id, error: res.error || 'Noma\'lum xato' });
          if (res.fatal) {
            roundLimited = true;
            queue.unshift(...pool.splice(0));
            return;
          }
        }

        done++;
        emit({
          type: 'PROGRESS', done, total, batchSize,
          message: `${done}/${total} kadr tayyor (batch: ${batchSize})`,
        });

        if (pool.length > 0) await sleep(cfg.betweenItemsMs);
      }
    };

    await Promise.all(tabs.map(worker));

    if (state.cancelled) break;

    if (roundLimited) {
      if (!limitHitOnce) {
        limitHitOnce = true;
        batchSize = cfg.fallbackBatchSize;
        emit({
          type: 'PROGRESS', done, total, batchSize,
          message: `Limit tugadi — ${batchSize} talik batchga o'tildi`,
        });
      } else {
        batchSize = Math.max(cfg.minBatchSize, Math.floor(batchSize / 2));
        emit({
          type: 'PROGRESS', done, total, batchSize,
          message: `Yana limit — ${batchSize} talik batchga tushdi`,
        });
      }
      await sleep(cfg.afterLimitWaitMs);
    }
  }

  jobs.delete(jobId);

  if (state.cancelled) {
    emit({ type: 'DONE', stats: { done, total, cancelled: true } });
  } else {
    emit({ type: 'DONE', stats: { done, total, cancelled: false } });
  }
}

// ── NurAuto sahifasi bilan aloqa (bridge orqali, long-lived port) ──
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

    if (msg?.type === 'START') {
      const { jobId, items } = msg;
      if (!Array.isArray(items) || items.length === 0) {
        port.postMessage({ type: 'ERROR', jobId, error: 'Promptlar bo\'sh' });
        return;
      }

      const emit = (payload) => {
        try {
          port.postMessage({ ...payload, jobId });
        } catch { /* port yopilgan */ }
      };

      try {
        await runJob(jobId, items, emit);
      } catch (err) {
        emit({ type: 'ERROR', error: err?.message || String(err) });
      }
    }
  });

  port.onDisconnect.addListener(() => {
    // Sahifa yopilsa barcha joblarni to'xtatamiz
    for (const state of jobs.values()) state.cancelled = true;
  });
});

// Popup uchun
chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (msg?.type === 'GET_STATUS') {
    findFlowTabs().then(async (tabs) => {
      respond({
        flowTabs: tabs.length,
        activeJobs: jobs.size,
        settings: await getSettings(),
      });
    });
    return true;
  }

  if (msg?.type === 'SAVE_SETTINGS') {
    chrome.storage.local.set({ settings: msg.settings }).then(() => respond({ ok: true }));
    return true;
  }

  return false;
});
