const $ = (id) => document.getElementById(id);

const FIELDS = ['batchSize', 'fallbackBatchSize', 'concurrency', 'outputsPerPrompt'];

function render(status) {
  $('tabs').textContent = status.flowTabs;
  $('tabs').className = 'val ' + (status.flowTabs > 0 ? 'ok' : 'warn');
  $('jobs').textContent = status.activeJobs;

  for (const f of FIELDS) {
    $(f).value = status.settings[f];
  }
  $('itemTimeoutSec').value = Math.round(status.settings.itemTimeoutMs / 1000);
  $('flowModel').value = status.settings.flowModel ?? '';
  if (!$('outputsPerPrompt').value) $('outputsPerPrompt').value = 20;
}

function load() {
  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (status) => {
    if (status) render(status);
  });
}

$('save').addEventListener('click', () => {
  const settings = {};
  for (const f of FIELDS) {
    settings[f] = Math.max(1, parseInt($(f).value, 10) || 1);
  }
  settings.itemTimeoutMs = Math.max(30, parseInt($('itemTimeoutSec').value, 10) || 180) * 1000;
  settings.flowModel = $('flowModel').value.trim();

  chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings }, (result) => {
    $('saved').textContent = chrome.runtime.lastError || !result?.ok ? 'Saqlanmadi' : 'Saqlandi';
    setTimeout(() => { $('saved').textContent = ''; }, 1800);
  });
});

$('open').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://flow.google.com/' });
});

load();
setInterval(load, 3000);

// Ochiq Flow oynasida sozlamani darhol qo'llash va natijani ko'rsatish
$('configure').addEventListener('click', async () => {
  const stored = await chrome.storage.local.get('settings');
  const flowConfig = {
    modelMatch: stored.settings?.flowModel
      ? [String(stored.settings.flowModel).toLowerCase()]
      : ['nano banana lite', 'nano banana'],
    outputsPerPrompt: Number(stored.settings?.outputsPerPrompt ?? 20),
  };

  const tabs = await chrome.tabs.query({ url: ['https://flow.google.com/*', 'https://labs.google/*'] });
  if (!tabs.length) {
    $('saved').textContent = "Flow oynasi ochiq emas";
    return;
  }

  chrome.tabs.sendMessage(tabs[0].id, { type: 'FLOW_CONFIGURE', flowConfig }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
      $('saved').textContent = 'Sozlanmadi — Flow sahifasini yangilang';
      return;
    }
    const r = res.report;
    $('saved').textContent = r.model
      ? `model: ${r.model}${r.outputs ? ` · ${r.outputs} ta` : ''}`
      : (r.notes?.[0] || 'model topilmadi');
  });
});
