import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { generateAccessToken } from '../src/modules/auth/jwt.js';
import { YouTubeService } from '../src/modules/youtube/youtube.service.js';

const channel = {
  channelName: 'Vault & Verse',
  subscriberCount: 3,
  videos: [{ title: 'A video', viewCount: 123, likeCount: 4, commentCount: 0, duration: 'PT1M', publishedAt: '2026-01-01' }],
};

test('analysis accepts browser channel data and retains server OAuth fallback', async () => {
  const previous = process.env.GUEST_MODE;
  process.env.GUEST_MODE = 'true';
  const oldAnalyze = YouTubeService.prototype.analyzeChannel;
  const oldStats = YouTubeService.prototype.getChannelStats;
  const oldVideos = YouTubeService.prototype.getVideos;
  let serverReads = 0;
  YouTubeService.prototype.analyzeChannel = async (_ai, input) => ({
    summary: input.channelName, bestTopics: [], workingPatterns: [], weakSpots: [], recommendedDuration: '', audience: '', nextActions: [],
  });
  YouTubeService.prototype.getChannelStats = async () => {
    serverReads++;
    return { channelName: 'Server channel', subscribers: 5 } as Awaited<ReturnType<typeof oldStats>>;
  };
  YouTubeService.prototype.getVideos = async () => [];
  const token = generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' });
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}/youtube/analyze-channel`;
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const response = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ browserChannel: channel }) });
    assert.equal(response.status, 200);
    const result = await response.json() as { data: { channel: { channelName: string; averageViews: number } } };
    assert.equal(result.data.channel.channelName, 'Vault & Verse');
    assert.equal(result.data.channel.averageViews, 123);
    assert.equal(serverReads, 0);

    const atLimit = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ browserChannel: { ...channel, videos: Array(50).fill(channel.videos[0]) } }) });
    assert.equal(atLimit.status, 200);
    const invalid = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ browserChannel: { ...channel, videos: Array(51).fill(channel.videos[0]) } }) });
    assert.equal(invalid.status, 400);

    const fallback = await fetch(base, { method: 'POST', headers, body: '{}' });
    assert.equal(fallback.status, 200);
    assert.equal(serverReads, 1);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    YouTubeService.prototype.analyzeChannel = oldAnalyze;
    YouTubeService.prototype.getChannelStats = oldStats;
    YouTubeService.prototype.getVideos = oldVideos;
    if (previous === undefined) delete process.env.GUEST_MODE;
    else process.env.GUEST_MODE = previous;
  }
});
