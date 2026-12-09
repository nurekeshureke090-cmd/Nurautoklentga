import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRelevantVideo, selectNicheVideos } from '../src/modules/research/relevance.js';
import { NICHE_CONFIGS } from '../src/modules/research/niches.config.js';
import type { YouTubeVideo } from '../src/modules/research/research.types.js';

const config = NICHE_CONFIGS.entire_history!;
const video = (videoId: string, title: string, viewCount: number): YouTubeVideo => ({ videoId, title, description: '', publishedAt: '2025-01-01', channelId: 'c', channelTitle: 'C', viewCount, likeCount: 0, commentCount: 0, duration: 'PT1H', thumbnail: '' });

test('full history niche rejects clickbait, other scripts and off-topic titles', () => {
  assert.equal(isRelevantVideo(video('a', 'The Entire History of the Roman Empire', 0), config), true);
  assert.equal(isRelevantVideo(video('b', 'Egypt Village Life _ Full Documentary & History in Urdu/Hindi', 0), config), false);
  assert.equal(isRelevantVideo(video('c', 'Kalash Valley Full Documentary 2026 | History, Culture & Amazing Traditions', 0), config), false);
  assert.equal(isRelevantVideo(video('d', 'HONDA CIVIC SINCE 1972', 0), config), false);
  assert.equal(isRelevantVideo(video('e', 'مصر کے گاؤں کی سیر history', 0), config), false);
  assert.equal(isRelevantVideo(video('f', 'The Impossible Mission', 0), config), false);
});

test('most viewed relevant videos come first and minViews applies only with enough results', () => {
  const few = selectNicheVideos([video('low', 'History of Japan', 74), video('high', 'History of Rome', 900_000)], config, 50);
  assert.deepEqual(few.map((v) => v.videoId), ['high', 'low']);
  const many = Array.from({ length: 12 }, (_, i) => video(`v${i}`, `History of empire ${i}`, 60_000 + i));
  const picked = selectNicheVideos([...many, video('tiny', 'History of Persia', 10)], config, 50);
  assert.equal(picked.length, 12);
  assert.equal(picked.some((v) => v.videoId === 'tiny'), false);
});

test('AI "how I made it" tutorials are rejected, real documentaries stay', () => {
  for (const title of [
    'I Made Viral Documentary Videos Using Only Claude Code (FREE PLUGIN)',
    'I Made VIRAL Netflix Style Documentary Using Gemini 4 NEON - FULL TUTORIAL',
    'Claude AI Can Now Create FULL Documentary Videos (FREE Method)',
    'The Most Advanced Claude AI Documentary Animation Skill Yet',
    'How I Make History Documentaries with ChatGPT',
    'Faceless History Channel: Full Documentary Workflow',
    'I made a history documentary in 10 minutes',
  ]) assert.equal(isRelevantVideo(video('x', title, 0), config), false, title);
  for (const title of [
    'The Entire History of the Roman Empire',
    'Project Gemini: The Missions That Took America to the Moon | Full Documentary',
    'Claude Monet: The Life of a Painter | Full History Documentary',
    'The History of Artificial Intelligence | Full Documentary',
  ]) assert.equal(isRelevantVideo(video('y', title, 0), config), true, title);
});
