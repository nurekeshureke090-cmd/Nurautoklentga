import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlowResults } from '../src/lib/flow-media-results';

test('partial out-of-order media retains each byte and preserves missing montage slots', () => {
  const items = [
    { id: '1-0', prompt: '#01 one', mode: 'image' as const },
    { id: '1-1', prompt: '#02 two', mode: 'image' as const },
    { id: '1-2', prompt: '#03 three', mode: 'image' as const },
  ];
  const data = new Map([
    ['1-2', { id: '1-2', base64: 'VklERU8=', mimeType: 'video/mp4', isVideo: true }],
    ['1-0', { id: '1-0', base64: 'SU1BR0U=', mimeType: 'image/jpeg', isVideo: false }],
  ]);
  const result = buildFlowResults(items, data, null, 'project-1', '#01 one\n\n#02 two\n\n#03 three');
  assert.equal(result.totalImages, 2);
  assert.deepEqual(result.sceneFrames, ['data:image/jpeg;base64,SU1BR0U=', null, 'data:video/mp4;base64,VklERU8=']);
  assert.deepEqual(result.images[0]?.shots, [result.sceneFrames![0], result.sceneFrames![2]]);
  assert.equal(result.sceneProjectId, 'project-1');
});

test('without known scene plan do not attach media to an unrelated montage', () => {
  const result = buildFlowResults([{ id: '2-0', prompt: 'test', mode: 'image' as const }], new Map([
    ['2-0', { id: '2-0', base64: 'QQ==', mimeType: 'image/png', isVideo: false }],
  ]), null);
  assert.equal(result.sceneFrames, undefined);
  assert.equal(result.images[0]?.imageUrl, 'data:image/png;base64,QQ==');
});
