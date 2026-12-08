import test from 'node:test';
import assert from 'node:assert/strict';
import { createInnertubeYouTubeAuth, isoDuration, parseRelative, parseViews } from '../src/server/youtube/innertube';

test('text helpers parse InnerTube view counts, relative dates and durations', () => {
  assert.equal(parseViews('1,234,567 views'), 1234567); assert.equal(parseViews('1.2M views'), 1200000); assert.equal(parseViews('No views'), 0);
  const now = Date.parse('2026-12-08T00:00:00Z');
  assert.equal(parseRelative('3 weeks ago', now), new Date(now - 21 * 86400000).toISOString());
  assert.equal(parseRelative('Streamed 2 days ago', now), new Date(now - 2 * 86400000).toISOString());
  assert.equal(isoDuration(3725), 'PT1H2M5S'); assert.equal(isoDuration(0), '');
});

test('adapter answers Data API shaped search, videos, channels and uploads without an API key', async () => {
  const filters: unknown[] = [];
  const node = (id: string, title: string) => ({ video_id: id, title: { toString: () => title }, author: { id: 'UCaaaaaaaaaaaaaaaaaaaaaa', name: 'Kings' }, view_count: { toString: () => '1,000 views' }, published: { toString: () => '2 days ago' }, duration: { seconds: 1500 }, thumbnails: [{ url: 'https://i.ytimg.com/x.jpg' }] });
  const client = {
    async search(q: string, f: unknown) { filters.push([q, f]); return { videos: [node('aaaaaaaaaaa', 'History of Rome'), { title: 'not a video' }] }; },
    async getChannel(id: string) { assert.equal(id, 'UCbbbbbbbbbbbbbbbbbbbbbb'); return { metadata: { title: 'Other' }, async getVideos() { return { videos: [node('bbbbbbbbbbb', 'Empire history')] }; } }; },
    async getBasicInfo(id: string) { return { basic_info: { title: `Info ${id}`, channel_id: 'UCc', author: 'C', view_count: 77, like_count: 7, duration: 60, publish_date: '2026-01-01' } }; },
  };
  const auth = createInnertubeYouTubeAuth(async () => client as any);
  const base = 'https://youtube.googleapis.com/youtube/v3/';
  const search = await auth.request({ url: base + 'search', params: { q: 'history', videoDuration: 'long', order: 'viewCount', publishedAfter: new Date(Date.now() - 5 * 86400000).toISOString(), maxResults: 50 } }) as any;
  assert.deepEqual(filters[0], ['history', { type: 'video', duration: 'over_twenty_mins', upload_date: 'week', prioritize: 'popularity' }]);
  assert.equal(search.data.items.length, 1); assert.equal(search.data.items[0].id.videoId, 'aaaaaaaaaaa'); assert.equal(search.data.items[0].snippet.channelId, 'UCaaaaaaaaaaaaaaaaaaaaaa');
  const uploads = await auth.request({ url: base + 'playlistItems', params: { playlistId: 'UUbbbbbbbbbbbbbbbbbbbbbb', part: ['snippet'] } }) as any;
  assert.equal(uploads.data.items[0].contentDetails.videoId, 'bbbbbbbbbbb'); assert.equal(uploads.data.items[0].snippet.channelId, 'UCaaaaaaaaaaaaaaaaaaaaaa');
  const videos = await auth.request({ url: base + 'videos', params: { id: ['aaaaaaaaaaa', 'ccccccccccc'] } }) as any;
  assert.equal(videos.data.items[0].statistics.viewCount, '1000'); assert.equal(videos.data.items[0].contentDetails.duration, 'PT25M');
  assert.equal(videos.data.items[1].statistics.likeCount, '7'); assert.equal(videos.data.items[1].snippet.publishedAt, '2026-01-01T00:00:00.000Z');
  const channels = await auth.request({ url: base + 'channels', params: { id: ['UCaaaaaaaaaaaaaaaaaaaaaa', 'UCzz'] } }) as any;
  assert.deepEqual(channels.data.items, [{ id: 'UCaaaaaaaaaaaaaaaaaaaaaa', snippet: { title: 'Kings' } }]);
  await assert.rejects(auth.request({ url: base + 'commentThreads' }), (e: any) => e.response?.status === 400);
  await assert.rejects(auth.request({ url: base + 'search', method: 'POST' }), /Unsupported/);
});

test('LockupView cards (new YouTube layout) are parsed with channel, views, date and duration', async () => {
  const { fromNode } = await import('../src/server/youtube/innertube');
  const t = (s: string, browseId?: string) => ({ toString: () => s, ...(browseId ? { runs: [{ text: s, endpoint: { payload: { browseId } } }] } : {}) });
  const now = Date.parse('2026-12-08T00:00:00Z');
  const v = fromNode({ content_id: 'abcdefghijk', content_type: 'VIDEO', duration: { seconds: 900 }, content_image: { image: [{ url: 'https://i.ytimg.com/t.jpg' }] },
    metadata: { title: t('The Entire History of Rome'), metadata: { metadata_rows: [{ metadata_parts: [{ text: t('Kings and Generals', 'UCMmaBzfCCwZ2KqaBJjkj0fw') }] }, { metadata_parts: [{ text: t('1.5M views') }, { text: t('2 weeks ago') }] }] } } } as any, undefined, now)!;
  assert.equal(v.videoId, 'abcdefghijk'); assert.equal(v.channelId, 'UCMmaBzfCCwZ2KqaBJjkj0fw'); assert.equal(v.channelTitle, 'Kings and Generals');
  assert.equal(v.viewCount, 1500000); assert.equal(v.seconds, 900); assert.equal(v.publishedAt, new Date(now - 14 * 86400000).toISOString());
  assert.equal(fromNode({ content_id: 'PLxxxxxxxxx', content_type: 'PLAYLIST', metadata: { title: t('x') } } as any), null);
});

test('when InnerTube fails or returns nothing, the adapter switches to the fallback for good', async () => {
  let fallbackCreated = 0; const seen: string[] = [];
  const fallback = async () => { fallbackCreated++; return { async request(o: any) { seen.push(new URL(String(o.url)).pathname); return { data: { items: [{ id: 'fromapi' }] } }; } }; };
  const client = { async search() { return { videos: [] }; }, async getChannel() { throw new Error('blocked'); }, async getBasicInfo() { throw new Error('blocked'); } };
  const auth = createInnertubeYouTubeAuth(async () => client as any, fallback);
  const base = 'https://youtube.googleapis.com/youtube/v3/';
  assert.deepEqual((await auth.request({ url: base + 'search', params: { q: 'x' } }) as any).data.items, [{ id: 'fromapi' }]);
  await auth.request({ url: base + 'videos', params: { id: ['aaaaaaaaaaa'] } });
  assert.equal(fallbackCreated, 1); assert.deepEqual(seen, ['/youtube/v3/search', '/youtube/v3/videos']);
  const noFallback = createInnertubeYouTubeAuth(async () => client as any);
  assert.deepEqual((await noFallback.request({ url: base + 'search', params: { q: 'x' } }) as any).data.items, []);
  await assert.rejects(noFallback.request({ url: base + 'playlistItems', params: { playlistId: 'UUbbbbbbbbbbbbbbbbbbbbbb' } }), (e: any) => e.response?.status === 502);
});
