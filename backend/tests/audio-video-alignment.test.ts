import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioService } from '../src/modules/audio/audio.service.js';
import { VideoGenerationSchema } from '../src/modules/video/video.types.js';

test('backend voiceover speaks audio narration rather than longer visual description', async () => {
  const service = new AudioService();
  const spoken: string[] = [];
  service.generateVoiceover = async (text) => {
    spoken.push(text);
    return { filePath: '/tmp/test.mp3', size: 42, chunks: 1 };
  };
  const result = await service.generateVoiceoverFromScript({ script: { title: 'Example', structure: [
    { part: 1, content: 'A long visual and script description', audio: 'Exact words.' },
    { part: 2, content: 'Fallback text.', audio: '' },
  ] } });
  assert.deepEqual(spoken, ['Exact words.', 'Fallback text.']);
  assert.deepEqual(result.parts.map((part) => part.text), spoken);
});

test('video request schema retains the positions of video clips', () => {
  const result = VideoGenerationSchema.parse({ title: 'Example', parts: [{ part: 1, audioUrl: '/storage/audio/a.mp3', imageUrls: ['/storage/images/a.png', '/storage/videos/b.mp4'], videoIndices: [1] }] });
  assert.deepEqual(result.parts[0]?.videoIndices, [1]);
});
