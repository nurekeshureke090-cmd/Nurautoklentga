import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { approveReferenceScript, attachReferenceAudio, newReferenceProject, parseReferenceIdeas, referenceIdeasPrompt, referenceScriptPrompt, selectReferenceIdea } from '../src/lib/horror2d/reference-workflow';
import { listReferenceProjects, loadReferenceAudio, saveReferenceProject } from '../src/lib/horror2d/reference-store';

const ideas = [{title:'The Quiet Room',hook:'A voice answers in the empty room.',thumbnailText:'NOT ALONE'}, {title:'The Last Bus',hook:'Someone sits behind the driver.',thumbnailText:'LAST STOP'}, {title:'The Window',hook:'The face outside never moves.',thumbnailText:'LOOK AGAIN'}];

test('explicit profile, language and duration are required and safe handoff never claims a real event', () => {
  assert.throws(() => newReferenceProject('x', 'vertical', 'en', 20), /40–120/);
  assert.throws(() => newReferenceProject('x', 'landscape', 'en', 30), /60–7200/);
  assert.throws(() => newReferenceProject('x', '' as any, 'en', 60), /Format/);
  const p = newReferenceProject('test-profile', 'vertical', 'hi', 60);
  assert.match(referenceIdeasPrompt(p), /vertical 9:16/);
  assert.match(referenceIdeasPrompt(p), /Hindi/);
  assert.match(referenceIdeasPrompt(p), /fiction as fiction/i);
  assert.throws(() => referenceScriptPrompt(p), /g‘oyani/);
});

test('idea and script approval gates reject invalid input and never mutate the old version', () => {
  const p = newReferenceProject('gates', 'landscape', 'en', 300);
  assert.deepEqual(parseReferenceIdeas('```json\n' + JSON.stringify(ideas) + '\n```'), ideas);
  assert.throws(() => parseReferenceIdeas('[{"title":"oops"}]'), /3–20/);
  assert.throws(() => approveReferenceScript(p, 'story '.repeat(15)), /g‘oyani/);
  const chosen = selectReferenceIdea(p, ideas[0]!);
  assert.equal(p.stage, 'ideas'); assert.equal(chosen.stage, 'script');
  assert.match(referenceScriptPrompt(chosen), /The Quiet Room/);
  assert.throws(() => selectReferenceIdea(chosen, ideas[1]!), /yangi ish/);
  assert.throws(() => approveReferenceScript(chosen, 'too short'), /30–50000/);
  const approved = approveReferenceScript(chosen, 'A strange sound came from the empty room. It answered back.');
  assert.equal(chosen.stage, 'script'); assert.equal(approved.stage, 'audio');
  assert.throws(() => attachReferenceAudio(chosen, {} as any), /tasdiqlang/);
});

test('atomic separate storage preserves other projects and audio, detects revision conflicts', async () => {
  const old = newReferenceProject('safe-old', 'landscape', 'en', 120);
  const fresh = newReferenceProject('safe-new', 'vertical', 'hi', 60);
  await saveReferenceProject(old, null); await saveReferenceProject(fresh, null);
  await assert.rejects(() => saveReferenceProject(old, null), /boshqa oynada/);
  const chosen = selectReferenceIdea(fresh, ideas[0]!);
  await saveReferenceProject(chosen, 0);
  await assert.rejects(() => saveReferenceProject(selectReferenceIdea(fresh, ideas[1]!), 0), /boshqa oynada/);
  const script = approveReferenceScript(chosen, 'There was a sound in the dark and no one was home.');
  await saveReferenceProject(script, 1);
  const blob = new Blob(['original audio bytes'], { type: 'audio/wav' });
  const withAudio = attachReferenceAudio(script, { key: 'audio-reference-1', filename: 'voice.wav', mime: blob.type, size: blob.size, durationSec: 5 });
  await assert.rejects(() => saveReferenceProject(withAudio, 2), /audio mos/);
  await saveReferenceProject(withAudio, 2, blob);
  assert.equal(await (await loadReferenceAudio('audio-reference-1'))!.text(), 'original audio bytes');
  const list = await listReferenceProjects();
  assert.deepEqual(list.find(p => p.id === old.id), old);
  assert.deepEqual(list.find(p => p.id === fresh.id), withAudio);
  assert.equal(withAudio.stage, 'visual-pending');
});

test('reference database does not touch the existing horror audio database', async () => {
  const existing = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('nurauto-horror', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('audio');
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = existing.transaction('audio', 'readwrite');
    tx.objectStore('audio').put({ bytes: new Uint8Array([11, 22, 33]), mimeType: 'audio/wav' }, 'old-project');
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
  const next = newReferenceProject('another-new', 'vertical', 'en', 90);
  await saveReferenceProject(next, null);
  const audio = await new Promise<any>((resolve, reject) => {
    const req = existing.transaction('audio', 'readonly').objectStore('audio').get('old-project');
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  assert.deepEqual([...audio.bytes], [11, 22, 33]);
  existing.close();
});
