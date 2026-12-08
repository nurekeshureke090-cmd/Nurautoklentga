import test from 'node:test';
import assert from 'node:assert/strict';
import { getVidiqInsights, parseKeywords, parseOutliers, VIDIQ_TOOLS } from '../src/server/composio/vidiq';

function withEnv<T>(env: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const old: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) { old[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  return fn().finally(() => { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
}

test('parsers read MCP text blocks holding JSON and ignore junk', () => {
  const data = { content: [{ type: 'text', text: JSON.stringify({ keywords: [{ keyword: 'history documentary', volume: '12,000', competition: 40, overall: 61 }, { keyword: 'no metrics' }] }) }, { type: 'text', text: 'Note: volume is monthly.' }] };
  assert.deepEqual(parseKeywords(data), [{ keyword: 'history documentary', volume: 12000, competition: 40, overall: 61 }]);
  const outliers = parseOutliers({ structuredContent: { videos: [{ videoId: 'dQw4w9WgXcQ', title: 'Rome', channel: { title: 'C' }, views: 900000, breakoutScore: 7.5 }, { videoId: 'bad', title: 'x' }] } });
  assert.deepEqual(outliers, [{ videoId: 'dQw4w9WgXcQ', title: 'Rome', channelTitle: 'C', views: 900000, breakoutScore: 7.5 }]);
});

test('insights call both Composio vidIQ tools with the server key and connected account', async () => {
  const calls: Array<{ url: string; headers: Record<string, string>; body: any }> = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    if (String(url).endsWith(VIDIQ_TOOLS.keywords)) return Response.json({ successful: true, data: { content: [{ type: 'text', text: '[{"keyword":"history documentary","volume":5000}]' }, { type: 'text', text: 'Note: estimates.' }] } });
    return Response.json({ successful: true, data: { videos: [{ videoId: 'abcdefghijk', title: 'The Entire History of Rome', views: 1000 }] } });
  }) as unknown as typeof fetch;
  await withEnv({ COMPOSIO_API_KEY: 'key', COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID: 'ca_test' }, async () => {
    const r = await getVidiqInsights('entire_history', fake);
    assert.equal(r.keywords[0]!.volume, 5000); assert.equal(r.outliers[0]!.videoId, 'abcdefghijk'); assert.deepEqual(r.notes, ['Note: estimates.']); assert.deepEqual(r.errors, []);
  });
  assert.equal(calls.length, 2);
  for (const c of calls) { assert.match(c.url, /^https:\/\/backend\.composio\.dev\/api\/v3\/tools\/execute\/VIDIQ_MCP_VIDIQ_/); assert.equal(c.headers['x-api-key'], 'key'); assert.equal(c.body.connected_account_id, 'ca_test'); }
  const out = calls.find((c) => c.url.endsWith(VIDIQ_TOOLS.outliers))!;
  assert.equal(out.body.arguments.language, 'en'); assert.equal(out.body.arguments.contentType, 'long');
});

test('missing config, unknown niche and exhausted credits are reported without calling out', async () => {
  let called = 0; const fake = (async () => { called++; return Response.json({ successful: false, error: 'Not enough credits' }); }) as unknown as typeof fetch;
  await withEnv({ COMPOSIO_API_KEY: undefined, COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID: undefined }, async () => { await assert.rejects(getVidiqInsights('history', fake), /NOT_CONFIGURED/); });
  assert.equal(called, 0);
  await withEnv({ COMPOSIO_API_KEY: 'k', COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID: 'ca_x' }, async () => {
    await assert.rejects(getVidiqInsights('__proto__', fake), /INVALID_NICHE/);
    await assert.rejects(getVidiqInsights('history', fake), /NO_CREDITS/);
  });
});
