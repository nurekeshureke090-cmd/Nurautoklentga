import assert from 'node:assert/strict';
import test from 'node:test';
import { generateCompetitorIdea, offlineCompetitorIdea, type CompetitorIdeaInput } from '../src/modules/video-ideas/competitor-idea.js';

const title = 'The 1983 Swedish Embassy Siege: What Really Happened?';

test('offline idea draft preserves the subject, year and uncertainty', () => {
  const result = offlineCompetitorIdea(title);
  assert.equal(result.sourceIndex, 1);
  assert.notEqual(result.title, title);
  assert.match(result.title, /1983/);
  assert.match(result.title, /Swedish/);
  assert.match(result.title, /Embassy/);
  assert.match(result.title, /Siege/);
  assert.match(result.title, /Questions Around/);
  assert.match(result.hook, /independent public sources/);
  assert.match(result.whyItWillWork, /Offline fallback/);
  assert.ok(result.title.length <= 200);
});

test('failed AI provider returns one clearly labelled local draft without retrying', async () => {
  let calls = 0;
  const fakeClient = {
    generateJSON: async () => {
      calls++;
      throw new Error('provider temporarily unavailable');
    },
  };
  const input = {
    videos: [
      { title, channel: 'Example', views: 1200, relativeToChannelSampleMedian: 1.8 },
      { title: 'The History of Swedish Naval Trade', channel: 'Example', views: 900, relativeToChannelSampleMedian: 1.2 },
    ],
    analysis: '{"direction":"history"}',
    retry: false,
  } satisfies CompetitorIdeaInput;
  const result = await generateCompetitorIdea(fakeClient as never, input);
  assert.equal(calls, 1);
  assert.equal(result.sourceIndex, 1);
  assert.match(result.whyItWillWork, /Offline fallback/);
  assert.match(result.title, /1983/);
});

test('valid AI output is still used without the offline fallback', async () => {
  const fakeClient = {
    generateJSON: async () => ({
      sourceIndex: 1,
      title: 'A New Look at the 1983 Swedish Embassy Siege',
      hook: 'What can public sources establish?',
      summary: 'A neutral, source-led overview.',
      whyItWillWork: 'Hypothesis from the sample.',
    }),
  };
  const result = await generateCompetitorIdea(fakeClient as never, {
    videos: [{ title, channel: 'Example', views: 1200, relativeToChannelSampleMedian: 1.8 }],
    analysis: '{}',
    retry: false,
  });
  assert.equal(result.title, 'A New Look at the 1983 Swedish Embassy Siege');
  assert.doesNotMatch(result.whyItWillWork, /Offline fallback/);
});
