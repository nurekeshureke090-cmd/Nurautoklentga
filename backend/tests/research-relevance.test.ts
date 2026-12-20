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

test('horror niche keeps only titles with a scary word', () => {
  const config = NICHE_CONFIGS.horror;
  for (const [title, description] of [
    ['The Old Mud House Was About to Collapse, So the Friends Built a Unique Tree House', 'scary stories horror ghost'],
    ["5 Brave Sisters' Giant Fish Ship | Saving the Mankers During the Flood!", 'story'],
    ['4 Village Girls Saved an Injured Mermaid & Built a Giant Magical Glass Aquarium', ''],
  ]) assert.equal(isRelevantVideo({ title, description }, config), false, title);
  for (const title of [
    'Indian Schools & Ghost Stories | FT. Types Of Ghosts',
    'Trip To Kuldara Village With Reo | Most Haunted Village Of India',
    'Serbian Dancing Lady Season 3 | Horror Story',
    '3 TRUE Scary Home Alone Stories',
  ]) assert.equal(isRelevantVideo({ title, description: '' }, config), true, title);
  assert.equal(isRelevantVideo({ title: 'Historias de terror reales en el bosque', description: '' }, NICHE_CONFIGS.horror_espanol), true);
  assert.equal(isRelevantVideo({ title: 'Receta fácil de pastel', description: 'historias de terror' }, NICHE_CONFIGS.horror_espanol), false);
});

test('2D history is not the old finance niche and accepts the requested country-history titles', () => {
  const animation = NICHE_CONFIGS.vault_verse;
  assert.ok(animation.searchKeywords.some(q => /animated/i.test(q)));
  assert.ok(animation.searchKeywords.every(q => !/money|wealth|financial/i.test(q)));
  assert.ok(animation.competitorChannels.includes('UCYjRQ6T2BxBnJtPytI9OnNg'));
  assert.ok(animation.competitorChannels.includes('UC-q0RDBWjYlYA2KkPzq0WSQ'));
  for (const title of [
    'Korea Survived Every Empire. Then It Was Split in One Night.',
    'The ENTIRE History of Japan: The Country Earthquakes Built',
    'Rome Never Really Fell: The Full Story of Rome',
    'The ENTIRE History of China in 17 Minutes',
    'The ENTIRE History of Judaism in 18 Minutes',
    'The ENTIRE History of Hinduism, From the Indus to Today, in 18 Minutes',
    'The ENTIRE History of Canada in 15 Minutes',
    'The ENTIRE History of Christianity in 15 Minutes',
    'The ENTIRE History of India in 16 Minutes',
  ]) {
    assert.equal(isRelevantVideo({title, description:'', channelTitle:'History in Minutes'}, animation), true, title);
  }
  for (const title of ['Why the US Dollar Dominates the World | The Power of Money', 'The History of Luxury: 5,000 Years of Power, Wealth and Desire', 'The Diamond Cartel']) {
    assert.equal(isRelevantVideo({title, description:'history'}, animation), false, title);
  }
  for (const sample of [
    { title: 'What If The Mongol Empire Had A Battle Royale? #1', description: '', channelTitle: 'Geo Map Animations' },
    { title: 'Which Countries LOVE and HATE the Roman Empire?', description: '', channelTitle: 'Geo Map Animations' },
    { title: 'BUDDHISM : THE UNTOLD STORY | ASHOKA | NALANDA', description: '', channelTitle: 'AIR - UPSC UNCOVERED' },
    { title: 'CBSE Class 12 History Pre-Board Exam Tomorrow', description: '', channelTitle: 'DSR STUDY POINT 2' },
    { title: 'History of the Mauryan Empire', description: 'మౌర్య సామ్రాజ్యం యొక్క పూర్తి చరిత్ర మరియు ముఖ్యమైన యుద్ధాల గురించి తెలుసుకోండి.' },
    { title: 'Ancient Roman Empire Explained', description: '', defaultAudioLanguage: 'hi' },
  ]) {
    assert.equal(isRelevantVideo(sample, animation), false, JSON.stringify(sample));
  }
});
