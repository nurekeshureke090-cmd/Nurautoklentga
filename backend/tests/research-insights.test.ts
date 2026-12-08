import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildInsights, buildKeywordIdeas, fetchYouTubeSuggestions } from '../src/modules/research/insights.js';
import type { YouTubeVideo } from '../src/modules/research/research.types.js';

const now = Date.parse('2026-12-08T00:00:00Z');
const v = (videoId: string, channelId: string, viewCount: number, hoursAgo: number, title = 'History of Rome'): YouTubeVideo => ({
  videoId, title, description: '', publishedAt: new Date(now - hoursAgo * 3_600_000).toISOString(), channelId, channelTitle: channelId,
  viewCount, likeCount: viewCount / 50, commentCount: viewCount / 100, duration: 'PT1H', thumbnail: '',
});

test('outliers rank by views against the channel average and report VPH and engagement', () => {
  const insights = buildInsights([v('a', 'big', 1_000_000, 1000), v('b', 'small', 500_000, 100), v('c', 'none', 10, 10)], new Map([['big', 2_000_000], ['small', 50_000]]), [], now);
  assert.deepEqual(insights.outliers.map((o) => [o.videoId, o.outlierScore]), [['b', 10], ['a', 0.5]]);
  assert.equal(insights.outliers[0]!.viewsPerHour, 5000);
  assert.equal(insights.outliers[0]!.engagementRate, 0.03);
});

test('keyword ideas favour early autocomplete suggestions few sampled titles cover', () => {
  const ideas = buildKeywordIdeas(['history of rome', 'history of japan', 'History of Rome'], [v('a', 'c', 1, 1, 'The History of Rome'), v('b', 'c', 1, 1, 'Rome: full history')]);
  assert.deepEqual(ideas.map((i) => [i.keyword, i.competingVideos, i.opportunity]), [['history of japan', 0, 95], ['history of rome', 2, 0]]);
});

test('autocomplete parsing tolerates failures', async () => {
  const ok = (async () => new Response(JSON.stringify(['q', ['a b', 'c', 5]]))) as unknown as typeof fetch;
  assert.deepEqual(await fetchYouTubeSuggestions('q', 'en', ok), ['a b', 'c']);
  const bad = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  assert.deepEqual(await fetchYouTubeSuggestions('q', 'en', bad), []);
});
