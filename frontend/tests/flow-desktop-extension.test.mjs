import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../extension/background.js', import.meta.url), 'utf8');
function background() {
  let handler;
  let saved = {};
  const chrome = {
    tabs: { query: async () => [{ id: 1 }, { id: 2 }] },
    storage: { local: { get: async () => ({ settings: saved }), set: async (value) => { saved = value.settings; } } },
    runtime: {
      getManifest: () => ({ version: '1.4.1' }),
      onMessage: { addListener: (fn) => { handler = fn; } },
      onConnect: { addListener: () => {} },
    },
  };
  vm.runInNewContext(source, { chrome, console, setTimeout, clearTimeout });
  const send = (message) => new Promise((resolve) => handler(message, {}, resolve));
  return { send };
}

test('desktop popup GET_STATUS returns defaults and real Flow tab count', async () => {
  const { send } = background();
  const status = await send({ type: 'GET_STATUS' });
  assert.equal(status.flowTabs, 2);
  assert.equal(status.activeJobs, 0);
  assert.equal(status.settings.itemTimeoutMs, 180000);
});

test('desktop popup SAVE_SETTINGS persists settings returned by status', async () => {
  const { send } = background();
  const response = await send({ type: 'SAVE_SETTINGS', settings: { batchSize: 7 } });
  assert.equal(response.ok, true);
  const status = await send({ type: 'GET_STATUS' });
  assert.equal(status.settings.batchSize, 7);
  assert.equal(status.settings.itemTimeoutMs, 180000);
});
