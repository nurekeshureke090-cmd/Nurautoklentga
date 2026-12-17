/**
 * NurAuto sahifasida ishlaydigan ko'prik.
 *
 * Sahifa `window.postMessage` orqali gaplashadi (extension ID'ni bilishi
 * shart emas), bu yerda esa background bilan port orqali aloqa qiladi.
 */

(() => {
  'use strict';

  const PAGE = 'nurauto';
  const EXT = 'nurauto-ext';

  let port = null;

  function connect() {
    if (port) return port;

    port = chrome.runtime.connect({ name: 'nurauto' });

    port.onMessage.addListener((msg) => {
      window.postMessage({ source: EXT, ...msg }, window.location.origin);
    });

    port.onDisconnect.addListener(() => {
      port = null;
      window.postMessage(
        { source: EXT, type: 'DISCONNECTED' },
        window.location.origin
      );
    });

    return port;
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'AUTOPILOT_DUE') {
      window.postMessage({ source: EXT, ...msg }, window.location.origin);
    }
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== PAGE) return;

    try {
      connect().postMessage(msg);
    } catch (err) {
      window.postMessage(
        { source: EXT, type: 'ERROR', jobId: msg.jobId, error: err?.message || 'Extension bilan aloqa yo\'q' },
        window.location.origin
      );
    }
  });

  // Sahifaga "men bor" deb bildirish — NurAuto shu belgini tekshiradi
  const mark = document.createElement('meta');
  mark.name = 'nurauto-flow-extension';
  mark.content = chrome.runtime.getManifest().version;
  document.head?.appendChild(mark);

  window.postMessage(
    { source: EXT, type: 'READY', version: chrome.runtime.getManifest().version },
    window.location.origin
  );

  console.log('[NurAuto] Flow bridge ulandi');
})();
