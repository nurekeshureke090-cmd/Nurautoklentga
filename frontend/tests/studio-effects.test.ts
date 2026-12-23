import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { applyMotionClips, applyStickFigures, planStudioSfx, stickPose, STUDIO_SFX_NAMES } from '../src/lib/studio-effects';
import { studioSfxSources } from '../src/lib/studio-sfx';
import { defaultFlowStyleForNiche, STICKMAN_FLOW_STYLE } from '../src/lib/flow-extension';
import { veoStyleForNiche } from '../src/lib/veo-intro';
import { loadStudioWork, newStudioWork, saveStudioWork, studioWorkForStickmanImages } from '../src/lib/unified-studio';

const voice = { language: 'en' as const, voice: 'test', rate: 0, pitch: 0, volume: 0 };
test('new 2D projects and 2D video prompts request original stick figures, not photorealistic figures', () => {
  assert.equal(defaultFlowStyleForNiche('vault_verse'), STICKMAN_FLOW_STYLE);
  assert.match(STICKMAN_FLOW_STYLE, /stick-figure/);
  assert.match(STICKMAN_FLOW_STYLE, /thin black stick arms and legs/);
  assert.match(veoStyleForNiche('vault_verse'), /moving arms/);
  assert.match(defaultFlowStyleForNiche('history'), /Photorealistic/);
});
test('separate stickman work keeps originals and audio, never sends or copies old images', async () => {
  const original = newStudioWork('original', voice, 'old style');
  original.niche = 'vault_verse';
  original.script = { title: 't', structure: [] } as any;
  original.voiceover = { parts: [{ part: 1, audioUrl: 'data:audio/wav;base64,YQ==' }] } as any;
  original.audioParts = original.voiceover!.parts;
  original.prompts = [{ id: '1-0', prompt: '#01 Illustrate one clear historical subject or action from this narration, with historically plausible setting: Modern technology.', beatText: 'Modern technology.', mode: 'image' }];
  original.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: false }];
  original.flowStarted = true;
  original.image = { totalImages: 1, images: [] } as any;
  original.introClips = [{ src: 'data:video/mp4;base64,YQ==', durationSec: 1 }];
  const snapshot = structuredClone(original);
  await saveStudioWork(original);
  const copy = studioWorkForStickmanImages(original, 'new');
  await saveStudioWork(copy);
  assert.deepEqual(original, snapshot);
  assert.deepEqual(await loadStudioWork('original'), snapshot);
  assert.equal(copy.style, STICKMAN_FLOW_STYLE);
  assert.equal(copy.flowStarted, false); assert.deepEqual(copy.media, []); assert.equal(copy.image, undefined);
  assert.deepEqual(copy.voiceover, original.voiceover); assert.equal(copy.prompts?.[0]?.beatText, original.prompts?.[0]?.beatText); assert.match(copy.prompts![0]!.prompt, /place and time/); assert.equal(copy.introClips, undefined);
  assert.throws(() => studioWorkForStickmanImages(original, original.id), /topilmadi/);
});
test('stick puppet is keyed by frame and genuinely moves arm, legs and props over time', () => {
  const frames = [{ num: 1, src: 'first' }, { num: 2, src: 'second' }];
  const result = applyStickFigures(frames, [{ frame: 2, action: 'toast', side: 'left' }]);
  assert.deepEqual(frames, [{ num: 1, src: 'first' }, { num: 2, src: 'second' }]);
  assert.equal(result[0]?.stick, undefined); assert.equal(result[1]?.stick?.action, 'toast');
  assert.notEqual(stickPose('toast', 0).arm, stickPose('toast', 1).arm);
  assert.notEqual(stickPose('gesture', 0).arm, stickPose('gesture', 0.5).arm);
  assert.notEqual(stickPose('walk', 0).leg, stickPose('walk', 0.2).leg);
});
test('synthesized effects are valid WAV data and stay tied to the correct narration frame', () => {
  const sources = studioSfxSources(STUDIO_SFX_NAMES);
  for (const name of STUDIO_SFX_NAMES) {
    assert.ok(sources[name]!.durationSec > 0);
    const bytes = Buffer.from(sources[name]!.src.split(',')[1]!, 'base64');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF'); assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  }
  const frames = [{ num: 1, startSec: 0, durationSec: 5 }, { num: 2, startSec: 5, durationSec: 3 }];
  const tracks = planStudioSfx(frames, [{ frame: 2, name: 'whoosh', offsetSec: 2.8, volume: 0.2 }], sources);
  assert.equal(tracks[0]?.startSec, 7.8); assert.ok(tracks[0]!.durationSec <= 0.201); assert.equal(tracks[0]?.volume, 0.2);
  assert.throws(() => planStudioSfx(frames, [{ frame: 2, name: 'whoosh', offsetSec: 3, volume: 0.2 }], sources), /tekshiring/);
  assert.throws(() => planStudioSfx(frames, [{ frame: 9, name: 'whoosh', offsetSec: 0, volume: 0.2 }], sources), /tekshiring/);
});


test('a separately uploaded motion clip covers only its slot, preserves stills, and validates speed', () => {
  const frames = [{ num: 1, src: 'still-a', durationSec: 4 }, { num: 2, src: 'still-b', durationSec: 4 }];
  const input = structuredClone(frames);
  const clip = { frame: 2, src: 'data:video/mp4;base64,YQ==', durationSec: 6 };
  const out = applyMotionClips(frames, [clip]);
  assert.deepEqual(frames, input); assert.equal(out[0]?.src, 'still-a');
  assert.equal(out[1]?.src, clip.src); assert.equal(out[1]?.playbackRate, 1.5);
  assert.throws(() => applyMotionClips(frames, [{ ...clip, durationSec: 20 }]), /mos emas/);
  assert.throws(() => applyMotionClips(frames, [{ ...clip, src: 'https://example.org/video.mp4' }]), /mos emas/);
});

test('saved effects and uploaded clips survive reload without changing narration or image', async () => {
  const work = newStudioWork('effects-save', voice, 'style');
  work.media = [{ id: '1-0', base64: 'YQ==', mimeType: 'image/png', isVideo: false }];
  work.voiceover = { parts: [{ part: 1, audioUrl: 'data:audio/wav;base64,YQ==' }] } as any;
  const media = structuredClone(work.media), narration = structuredClone(work.voiceover);
  work.stickFigures = [{ frame: 1, action: 'toast', side: 'right' }];
  work.soundEffects = [{ frame: 1, name: 'clink', offsetSec: 1, volume: 0.2 }];
  work.motionClips = [{ frame: 1, src: 'data:video/mp4;base64,YQ==', durationSec: 3 }];
  await saveStudioWork(work);
  const loaded = await loadStudioWork(work.id);
  assert.deepEqual(loaded?.media, media); assert.deepEqual(loaded?.voiceover, narration);
  assert.deepEqual(loaded?.stickFigures, work.stickFigures); assert.deepEqual(loaded?.soundEffects, work.soundEffects); assert.deepEqual(loaded?.motionClips, work.motionClips);
});

test('automatic effects cover every frame, vary, and preserve saved cues without duplication', async () => {
  const { automaticStudioCues } = await import('../src/lib/studio-effects');
  const frames = [
    { num: 1, startSec: 0, durationSec: 3, prompt: 'A person walking along the street', voiceText: 'They walked home.', sceneNum: 1 },
    { num: 2, startSec: 3, durationSec: 4, prompt: 'Glasses clink at a toast', voiceText: 'They raised a glass.', sceneNum: 2 },
    { num: 3, startSec: 7, durationSec: 3, prompt: 'A quiet factory', voiceText: 'The business expanded.', sceneNum: 3 },
    { num: 4, startSec: 10, durationSec: 2, prompt: 'A factory exterior', voiceText: 'Production grew.', sceneNum: 4 },
    { num: 5, startSec: 12, durationSec: 4, prompt: 'A historical map', voiceText: 'New markets.', sceneNum: 5 },
  ];
  const saved = [{ frame: 4, name: 'whoosh' as const, offsetSec: .2, volume: .15 }];
  const original = structuredClone({ frames, saved });
  const cues = automaticStudioCues(frames, saved);
  assert.equal(cues.length, frames.length);
  assert.deepEqual(cues.find(c => c.frame === 4), saved[0]);
  assert.equal(cues.find(c => c.frame === 1)?.name, 'footstep');
  assert.equal(cues.find(c => c.frame === 2)?.name, 'clink');
  assert.ok(new Set(cues.map(c => c.name)).size >= 4);
  assert.deepEqual({ frames, saved }, original);
  assert.deepEqual(automaticStudioCues(frames, saved), cues);
  const tracks = planStudioSfx(frames, cues, studioSfxSources(cues.map(c => c.name)));
  assert.equal(tracks.length, frames.length);
  for (const track of tracks) assert.ok(track.volume <= .15 && track.durationSec > 0);
});

test('stale saved cues do not break montage or get erased, and repeated narration is not treated as per-frame evidence', async () => {
  const { automaticStudioCues } = await import('../src/lib/studio-effects');
  const frames = [
    { num: 1, startSec: 0, durationSec: 1, prompt: 'A landscape', voiceText: 'An explosion happened.', sceneNum: 1 },
    { num: 2, startSec: 1, durationSec: 1, prompt: 'A building', voiceText: 'An explosion happened.', sceneNum: 1 },
  ];
  const saved = [{ frame: 1, name: 'clink' as const, offsetSec: 5, volume: .2 }, { frame: 9, name: 'boom' as const, offsetSec: 0, volume: .2 }];
  const original = structuredClone(saved);
  const cues = automaticStudioCues(frames, saved);
  assert.equal(cues.length, 2);
  assert.ok(cues.every(c => c.name !== 'boom' && c.name !== 'clink'));
  assert.deepEqual(saved, original);
  assert.equal(planStudioSfx(frames, cues, studioSfxSources(cues.map(c => c.name))).length, 2);
});

test('removed gesture is not rendered and saved figure data stays intact', async () => {
  const { retainedStudioFigures } = await import('../src/lib/studio-effects');
  const saved = [{ frame: 1, action: 'gesture' as const, side: 'left' as const }, { frame: 2, action: 'toast' as const, side: 'right' as const }];
  const copy = structuredClone(saved);
  const figures = retainedStudioFigures(saved);
  const frames = applyStickFigures([{ num: 1 }, { num: 2 }], figures);
  assert.equal(frames[0]?.stick, undefined);
  assert.equal(frames[1]?.stick?.action, 'toast');
  assert.deepEqual(saved, copy);
});
