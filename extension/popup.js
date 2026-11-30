const $ = (id) => document.getElementById(id);

const FIELDS = ['batchSize', 'fallbackBatchSize', 'concurrency'];

function render(status) {
  $('tabs').textContent = status.flowTabs;
  $('tabs').className = 'val ' + (status.flowTabs > 0 ? 'ok' : 'warn');
  $('jobs').textContent = status.activeJobs;

  for (const f of FIELDS) {
    $(f).value = status.settings[f];
  }
  $('itemTimeoutSec').value = Math.round(status.settings.itemTimeoutMs / 1000);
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

  chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings }, () => {
    $('saved').textContent = 'Saqlandi';
    setTimeout(() => { $('saved').textContent = ''; }, 1800);
  });
});

$('open').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://flow.google.com/' });
});

load();
setInterval(load, 3000);
