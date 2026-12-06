import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createYouTubeMarketingServer } from '../src/server/youtube-marketing/server.mjs';

async function connected(auth) {
  const server = createYouTubeMarketingServer(auth);
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st); await client.connect(ct);
  return {client, close: async () => { await client.close(); await server.close(); }};
}
function mockAuth(id) {
  return { request: async ({url}) => {
    if (String(url).includes('youtubeanalytics.googleapis.com')) return { data: { columnHeaders: [{name:'views'}], rows: [[id]] } };
    if (String(url).includes('/channels')) return { data: { items: [{id, snippet: {title: `Channel ${id}`}, statistics: {viewCount:'99', videoCount:'1'}}] } };
    if (String(url).includes('/search')) return { data: {items: [{id: {videoId: 'vid'}}]} };
    if (String(url).includes('/videos')) return { data: {items: [{id:'vid', snippet: {title:`Video ${id}`}, contentDetails:{duration:'PT1M'}, statistics:{viewCount:'2'}, status:{privacyStatus:'public'}}]} };
    throw new Error('unexpected url');
  }};
}
test('actual MCP protocol uses isolated auth instances and never enables write tools', async () => {
  const a = await connected(mockAuth('A')); const b = await connected(mockAuth('B'));
  try {
    const tools = (await a.client.listTools()).tools.map(x => x.name);
    assert.equal(tools.length, 8);
    for (const unsafe of ['update_video_seo', 'post_video_comment', 'set_video_thumbnail', 'upload_video']) assert.ok(!tools.includes(unsafe));
    const [ra, rb] = await Promise.all([a.client.callTool({name:'get_channel_overview', arguments:{}}), b.client.callTool({name:'get_channel_overview', arguments:{}})]);
    assert.equal(JSON.parse(ra.content[0].text).id, 'A'); assert.equal(JSON.parse(rb.content[0].text).id, 'B');
    const invalid = await a.client.callTool({name:'update_video_seo', arguments:{video_id:'x', title:'x'}}); assert.equal(invalid.isError, true);
    const invalidArgs = await a.client.callTool({name:'get_all_videos', arguments:{maxResults:999}}); assert.equal(invalidArgs.isError, true);
    const analytics = await b.client.callTool({name:'get_top_videos_analytics', arguments:{}});
    assert.deepEqual(JSON.parse(analytics.content[0].text).rows, [['B']]);
    const combo = await a.client.callTool({name:'analyze_and_suggest_topics', arguments:{}});
    assert.equal(JSON.parse(combo.content[0].text).top_videos_by_views[0].title, 'Video A');
  } finally { await Promise.all([a.close(), b.close()]); }
});
test('Google failures do not leak raw errors or tokens to the caller', async () => {
  const x = await connected({request: async () => { throw Object.assign(new Error('secret token should not leak'), {code:401}); }});
  try { const result = await x.client.callTool({name:'get_channel_overview', arguments:{}}); assert.equal(result.isError, true); assert.doesNotMatch(result.content[0].text, /secret token/); }
  finally { await x.close(); }
});


test('niche research uses selected niche via MCP and returns actual public video evidence', async () => {
  const queries = [];
  const auth = {request: async ({url, params}) => {
    if (String(url).includes('/search')) { queries.push(params.q); return {data:{items:[{id:{videoId:'v1'},snippet:{title:'Ancient discovery',channelId:'channel',channelTitle:'Channel'}}]}}; }
    if (String(url).includes('/videos')) return {data:{items:[{id:'v1',snippet:{title:'Ancient discovery',channelId:'channel',channelTitle:'Channel',publishedAt:'2025-01-01'},statistics:{viewCount:'125',likeCount:'5',commentCount:'2'},contentDetails:{duration:'PT5M'}}]}};
    throw new Error('unexpected API');
  }};
  const x = await connected(auth);
  try {
    const result = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'history'}});
    assert.equal(result.isError, undefined); const data = JSON.parse(result.content[0].text);
    assert.deepEqual(queries, ['hidden history','history documentary']);
    assert.equal(data.niche,'Uncover History'); assert.equal(data.videoCount,1); assert.equal(data.videos[0].viewCount,125); assert.equal(data.videos[0].channelTitle,'Channel');
    const bad = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'__proto__'}}); assert.equal(bad.isError,true);
    const wrong = await x.client.callTool({name:'search_niche_videos', arguments:{niche:'horror', extra:'x'}}); assert.equal(wrong.isError,true);
  } finally { await x.close(); }
});
