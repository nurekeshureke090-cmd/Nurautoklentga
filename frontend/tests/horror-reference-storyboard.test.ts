import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { approveReferenceScript, attachReferenceAudio, newReferenceProject, selectReferenceIdea } from '../src/lib/horror2d/reference-workflow';
import { approveReferenceStoryboard, parseReferenceStoryboard, referenceStoryboardPrompt } from '../src/lib/horror2d/reference-storyboard';
import { listReferenceProjects, loadReferenceAudio, saveReferenceProject } from '../src/lib/horror2d/reference-store';

const idea = {title:'The Empty Station',hook:'A voice answers in an empty station.',thumbnailText:'LAST TRAIN'};
const shots = Array.from({length: 12}, (_, i) => ({ start:i*10, end:(i+1)*10, location:i < 6 ? 'Station' : 'Road', visual:'Dark painted setting', action:'Character investigates', soundEffects:i === 5 ? ['footsteps'] : [] }));
function project(id: string) {
  const p = newReferenceProject(id,'landscape','en',120);
  const selected = selectReferenceIdea(p, idea);
  const scripted = approveReferenceScript(selected, 'An empty station waited in the night. A voice called from the road.');
  const blob = new Blob(['my voice bytes'], {type:'audio/wav'});
  const ready = attachReferenceAudio(scripted, { key:`${id}-audio`, filename:'voice.wav', mime:blob.type, size:blob.size, durationSec:120 });
  return {p, selected, scripted, ready, blob};
}

test('long storyboard covers whole audio with meaningful locations and does not call AI', () => {
  const {ready} = project('plan-prompt');
  const prompt = referenceStoryboardPrompt(ready);
  assert.match(prompt, /120\.000 seconds/);
  assert.match(prompt, /not just 10 or 16 seconds/);
  assert.match(prompt, /two story-appropriate locations/);
  assert.match(prompt, /twice the human/);
  assert.deepEqual(parseReferenceStoryboard('```json\n'+JSON.stringify(shots)+'\n```',120),shots);
  assert.throws(() => parseReferenceStoryboard(JSON.stringify(shots.slice(0,2)),120), /oxirgi audio/);
  assert.throws(() => parseReferenceStoryboard(JSON.stringify(shots.map(s => ({...s,location:'Station'}))),120), /ikki xil joy/);
  assert.throws(() => parseReferenceStoryboard(JSON.stringify(shots.map((s,i) => i === 1 ? {...s,start:10.2} : s)),120), /uzluksiz/);
  assert.throws(() => parseReferenceStoryboard(JSON.stringify([{...shots[0],end:16}]),120), /15 soniyadan/);
  assert.throws(() => parseReferenceStoryboard('not JSON',120), /JSON/);
});

test('approval stores plan on isolated project and preserves original audio and older versions', async () => {
  const {p, selected, scripted, ready, blob} = project('storyboard-safety');
  await saveReferenceProject(p,null);
  await saveReferenceProject(selected,0);
  await saveReferenceProject(scripted,1);
  await saveReferenceProject(ready,2,blob);
  const withPlan = approveReferenceStoryboard(ready,JSON.stringify(shots));
  assert.equal(ready.storyboard,undefined);
  assert.equal(withPlan.storyboard?.length,12);
  assert.equal(withPlan.stage,'visual-pending');
  await saveReferenceProject(withPlan,3);
  await assert.rejects(() => saveReferenceProject(withPlan,3), /boshqa oynada/);
  assert.equal(await (await loadReferenceAudio('storyboard-safety-audio'))!.text(),'my voice bytes');
  assert.deepEqual((await listReferenceProjects()).find(v => v.id===p.id),withPlan);
  assert.throws(() => approveReferenceStoryboard(withPlan,JSON.stringify(shots)),/allaqachon/);
});
