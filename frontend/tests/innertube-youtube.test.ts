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
