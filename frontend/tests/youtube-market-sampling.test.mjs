import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createYouTubeMarketingServer, NICHES, countReferenceFormatHits } from '../src/server/youtube-marketing/server.mjs';
import { isRelevantVideo } from '../src/server/youtube-marketing/relevance.mjs';

async function connect(auth) {
  const server = createYouTubeMarketingServer(auth);
  const client = new Client({ name: 'sampling-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, close: async () => { await client.close(); await server.close(); } };
}

test('Paper Billions reference seed accepts company-story title formats without generic finance keywords', () => {
  const override = NICHES.vault_verse.seedChannelOverrides['UCMQDlRCUK5Lh7kxp_fqFK3w'];
  const paperConfig = { ...NICHES.vault_verse, ...override };
  assert.deepEqual(paperConfig.requiredTerms, []);
  assert.equal(isRelevantVideo({ title: 'Why Oracle Just Crashed', channelTitle: 'Paper Billions' }, paperConfig), true);
});

test('one title cannot qualify a new channel; two distinct uploads can', () => {
  assert.equal(countReferenceFormatHits(['The ENTIRE History of Ireland in 20 Minutes'], 'entire_history'), 1);
  assert.equal(countReferenceFormatHits([
    'The ENTIRE History of Ireland in 20 Minutes',
    'The ENTIRE History of Prussia in 18 Minutes',
  ], 'entire_history'), 2);
  assert.equal(countReferenceFormatHits([
    'The End of Goa Tourism? Goa vs Thailand, Vietnam & Bali | Business Case',
    'How Big Is Canada, Really?',
    'Sheru Bhai’s Son Bought the Whole Company! | Moral Story',
    'Poor to Rich Story | Sheru Bhai & Aloo Tea Business Empire',
    'You Wake Up in Ancient Rome — Can You Survive One Day?',
  ], 'vault_verse'), 0);
  assert.equal(countReferenceFormatHits([
    'How Twitter Went From a $44 Billion Disaster to a $100 Billion Win',
    'Why Oracle Just Crashed',
  ], 'vault_verse'), 2);
});

test('history niches reject map animation and countryball titles', () => {
  for (const niche of ['vault_verse', 'entire_history']) {
    const config = NICHES[niche];
    for (const sample of [
      { title: 'Evolution of Spain from 40000 BC - 10000 (Map Animation)', channelTitle: 'Map Empire' },
      { title: 'Evolution of North Korea (Map Animation)', channelTitle: 'Map Empire' },
      { title: 'Which Countries LOVE and HATE the Roman Empire? #Countryballs', channelTitle: 'Geo Map Animations' },
    ]) assert.equal(isRelevantVideo(sample, config), false, JSON.stringify(sample));
  }
});

test('generic keyword hits and single-video channels are excluded from documentary samples', async () => {
  const recent = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const channels = [
    { id: 'UC' + 'a'.repeat(22), name: 'Archive in Minutes', titles: ['The Entire History of Italy in 20 Minutes', '700 Years of Prussia | The Entire History in 18 Minutes'] },
    { id: 'UC' + 'b'.repeat(22), name: 'Saanjh Explanation', titles: ['The End of Goa Tourism? | Business Case', 'How Big Is Canada, Really?'] },
    { id: 'UC' + 'c'.repeat(22), name: 'Ultra Sheru AI', titles: ['Sheru Bhai’s Son Created His Own Amazon Jungle', 'Poor to Rich Story | Sheru Bhai & Aloo Tea Business Empire'] },
    { id: 'UC' + 'd'.repeat(22), name: 'The Last Flag', titles: ['The Entire History of Ireland’s Priest Hunters in 20 Minutes'] },
  ];
  const candidates = channels.flatMap((ch, ci) => ch.titles.map((title, ti) => ({
    id: `vid${ci}${String(ti).padStart(8, '0')}`,
    channelId: ch.id, channelTitle: ch.name, title, publishedAt: recent,
  })));
  const byId = new Map(candidates.map(v => [v.id, v]));
  const auth = { request: async ({ url, params }) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith('/search')) return { data: { items: params.publishedAfter ? candidates.map(v => ({
      id: { videoId: v.id },
      snippet: { title: v.title, channelId: v.channelId, channelTitle: v.channelTitle, publishedAt: v.publishedAt, description: '' },
    })) : [] } };
    if (path.endsWith('/playlistItems')) return { data: { items: [] } };
    if (path.endsWith('/channels')) {
      const ids = Array.isArray(params.id) ? params.id : String(params.id).split(',');
      return { data: { items: ids.map(id => ({ id, snippet: { title: channels.find(ch => ch.id === id)?.name ?? 'Reference channel' } })) } };
    }
    if (path.endsWith('/videos')) {
      const ids = Array.isArray(params.id) ? params.id : String(params.id).split(',');
      return { data: { items: ids.flatMap(id => {
        const v = byId.get(id);
        return v ? [{ id, snippet: { title: v.title, channelId: v.channelId, channelTitle: v.channelTitle, publishedAt: v.publishedAt }, statistics: { viewCount: '1000' }, contentDetails: { duration: 'PT10M' } }] : [];
      }) } };
    }
    throw new Error('Unexpected endpoint ' + path);
  }};
  const connected = await connect(auth);
  try {
    const response = await connected.client.callTool({ name: 'research_competitor_channels', arguments: { niche: 'vault_verse', days: 7, duration: 'medium' } });
    assert.equal(response.isError, undefined, response.content?.[0]?.text);
    const result = JSON.parse(response.content[0].text);
    assert.ok(result.channels.some(c => c.name === 'Archive in Minutes'));
    assert.ok(!result.channels.some(c => ['Saanjh Explanation', 'Ultra Sheru AI', 'The Last Flag'].includes(c.name)));
  } finally {
    await connected.close();
  }
});

test('seven-day sample merges fresh search hits, filters weak channels, and returns more than five videos', async () => {
  const recent = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const good = Array.from({ length: 7 }, (_, i) => [0, 1].map(part => ({
    id: `vid${String(i).padStart(7, '0')}${part}`,
    channelId: `UC${String(i).padStart(22, 'a')}`,
    channelTitle: `Illustrated History ${i + 1}`,
    title: part === 0
      ? `The Entire History of Italy in 20 Minutes - Episode ${i + 1}`
      : `The Full History of Rome Explained in 18 Minutes - Episode ${i + 1}`,
    publishedAt: recent,
  }))).flat();
  const bad = [
    { id: 'mapvideo001', channelId: 'UC' + 'b'.repeat(22), channelTitle: 'Map Empire', title: 'Evolution of Spain from 40000 BC - 10000 (Map Animation)', publishedAt: recent },
    { id: 'globevideo01', channelId: 'UC' + 'c'.repeat(22), channelTitle: 'GlobeRot', title: 'How Big Is Canada, Really?', publishedAt: recent },
    { id: 'roccovideo01', channelId: 'UC' + 'd'.repeat(22), channelTitle: 'ROCCO', title: 'How Every Famous Queen in History Died', publishedAt: recent },
    { id: 'oldvideo0001', channelId: 'UC' + 'e'.repeat(22), channelTitle: 'History Channel', title: 'The Entire History of France in 20 Minutes', publishedAt: old },
  ];
  const candidates = [...good, ...bad];
  const byId = new Map(candidates.map(v => [v.id, v]));
  const calls = [];
  const auth = {
    request: async ({ url, params }) => {
      const path = new URL(String(url)).pathname;
      calls.push({ path, params });
      if (path.endsWith('/search')) {
        return { data: { items: params.publishedAfter ? candidates.map(v => ({
          id: { videoId: v.id },
          snippet: { title: v.title, channelId: v.channelId, channelTitle: v.channelTitle, publishedAt: v.publishedAt, description: '' },
        })) : [] } };
      }
      if (path.endsWith('/playlistItems')) return { data: { items: [] } };
      if (path.endsWith('/channels')) {
        const ids = Array.isArray(params.id) ? params.id : String(params.id).split(',');
        return { data: { items: ids.map(id => ({ id, snippet: { title: candidates.find(v => v.channelId === id)?.channelTitle ?? 'Reference channel' } })) } };
      }
      if (path.endsWith('/videos')) {
        const ids = Array.isArray(params.id) ? params.id : String(params.id).split(',');
        return { data: { items: ids.flatMap(id => {
          const v = byId.get(id);
          return v ? [{
            id,
            snippet: { title: v.title, channelId: v.channelId, channelTitle: v.channelTitle, publishedAt: v.publishedAt, description: '', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } } },
            statistics: { viewCount: '1000', likeCount: '20', commentCount: '3' },
            contentDetails: { duration: 'PT10M' },
          }] : [];
        }) } };
      }
      throw new Error('Unexpected YouTube endpoint: ' + path);
    },
  };
  const connected = await connect(auth);
  try {
    const response = await connected.client.callTool({
      name: 'research_competitor_channels',
      arguments: { niche: 'vault_verse', days: 7, duration: 'medium' },
    });
    assert.equal(response.isError, undefined, response.content?.[0]?.text);
    const result = JSON.parse(response.content[0].text);
    assert.equal(result.days, 7);
    assert.equal(result.requestedDays, undefined);
    assert.equal(result.research.videoCount, 14);
    assert.equal(result.channels.length, 7);
    assert.ok(result.research.videos.every(v => Date.parse(v.publishedAt) >= Date.parse(result.publishedAfter)));
    assert.ok(result.research.videos.every(v => !['Map Empire', 'GlobeRot', 'ROCCO'].includes(v.channelTitle)));
    assert.ok(result.research.videos.every(v => !/map animation|countryball/i.test(v.title)));
    assert.equal(calls.filter(c => c.path.endsWith('/search')).length, 6);
  } finally {
    await connected.close();
  }
});
