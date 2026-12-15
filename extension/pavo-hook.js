/**
 * NurAuto — Pavo AI tarmoq ilgagi (v1.9.0), MAIN world, document_start.
 *
 * Sahifaning fetch/XHR javoblaridan video havolalarini (.mp4/.webm/.mov) topib,
 * izolyatsiya qilingan pavo-agent.js ga window.postMessage orqali yuboradi.
 * Javoblar hech qachon o'zgartirilmaydi va xato tashlanmaydi.
 */
(() => {
  'use strict';

  function extractVideoUrls(text) {
    const out = [];
    try {
      if (typeof text !== 'string' || !text) return out;
      const clean = text.replace(/\\\//g, '/').replace(/\\u002[fF]/g, '/');
      const re = /https?:\/\/[^\s"'<>\\]+?\.(mp4|webm|mov)(\?[^\s"'<>\\]*)?/gi;
      let m;
      while ((m = re.exec(clean)) && out.length < 50) {
        const url = m[0];
        if (!/^https:\/\//i.test(url)) continue;
        if (!out.includes(url)) out.push(url);
      }
    } catch { /* never throw */ }
    return out;
  }
  globalThis.__nurPavoExtract = extractVideoUrls;

  if (typeof window === 'undefined' || window.__nurPavoHook) return;
  window.__nurPavoHook = true;

  const VIDEO_PATH = /\.(mp4|webm)(\?|#|$)/i;

  function report(urls) {
    try {
      if (!urls || !urls.length) return;
      window.postMessage({ source: 'nurauto-pavo-hook', urls, at: Date.now() }, location.origin);
    } catch { /* ignore */ }
  }

  function scan(text, responseUrl) {
    const urls = extractVideoUrls(text);
    try {
      if (responseUrl && /^https:\/\//i.test(responseUrl) && VIDEO_PATH.test(responseUrl) && !urls.includes(responseUrl)) urls.push(responseUrl);
    } catch { /* ignore */ }
    report(urls);
  }

  const textual = (type) => /json|text|javascript|xml/i.test(type || '');

  try {
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = function (...args) {
        const p = origFetch.apply(this, args);
        try {
          p.then((res) => {
            try {
              const type = res.headers.get('content-type') || '';
              if (VIDEO_PATH.test(res.url || '')) { report(/^https:\/\//i.test(res.url) ? [res.url] : []); return; }
              if (!textual(type)) return;
              res.clone().text().then((t) => scan(t, res.url)).catch(() => {});
            } catch { /* ignore */ }
          }, () => {});
        } catch { /* ignore */ }
        return p;
      };
    }
  } catch { /* ignore */ }

  try {
    const proto = XMLHttpRequest.prototype;
    const origOpen = proto.open;
    const origSend = proto.send;
    proto.open = function (method, url, ...rest) {
      try { this.__nurPavoUrl = String(url); } catch { /* ignore */ }
      return origOpen.call(this, method, url, ...rest);
    };
    proto.send = function (...args) {
      try {
        this.addEventListener('load', () => {
          try {
            const rt = this.responseType;
            const url = this.responseURL || this.__nurPavoUrl || '';
            if (rt === '' || rt === 'text') scan(this.responseText, url);
            else if (rt === 'json') scan(JSON.stringify(this.response), url);
            else scan('', url);
          } catch { /* ignore */ }
        });
      } catch { /* ignore */ }
      return origSend.apply(this, args);
    };
  } catch { /* ignore */ }
})();
