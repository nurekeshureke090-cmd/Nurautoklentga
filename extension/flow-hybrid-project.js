/*
 * Project binding for a future opt-in video-first run. No browser API calls,
 * tabs, navigation, clicks, network requests, or credit use happen here.
 * A caller must explicitly choose one existing project and recheck it before
 * every submission; never guess the first Flow tab or create a new project.
 */
(function (root) {
  'use strict';

  function projectIdentity(raw) {
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
      let match = null;
      if (url.hostname === 'flow.google.com') match = /^\/project\/([a-z0-9_-]{6,128})\/?$/i.exec(url.pathname);
      else if (url.hostname === 'labs.google') match = /^\/fx\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?tools\/flow\/project\/([a-z0-9_-]{6,128})\/?$/i.exec(url.pathname);
      if (!match) return null;
      return { origin: url.origin, project: match[1] };
    } catch { return null; }
  }

  function bindSelectedProject(tabs, selectedTabId) {
    if (!Number.isSafeInteger(selectedTabId) || selectedTabId < 0 || !Array.isArray(tabs)) return null;
    const matches = tabs.filter(tab => tab && tab.id === selectedTabId);
    if (matches.length !== 1 || matches[0].status !== 'complete') return null;
    const project = projectIdentity(matches[0].url);
    return project ? { tabId: selectedTabId, ...project } : null;
  }

  function isBoundProject(binding, tab) {
    if (!binding || !tab || tab.id !== binding.tabId || tab.status !== 'complete') return false;
    const current = projectIdentity(tab.url);
    return !!current && current.origin === binding.origin && current.project === binding.project;
  }

  const api = { projectIdentity, bindSelectedProject, isBoundProject };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.__nurautoFlowHybridProject = api;
})(typeof self !== 'undefined' ? self : null);
