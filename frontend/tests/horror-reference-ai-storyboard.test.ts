import test from 'node:test';
import assert from 'node:assert/strict';
import { generateReferenceStoryboardDraft, referenceStoryboardRequestCount } from '../src/lib/horror2d/reference-ai-storyboard';
import type { HorrorTextAI } from '../src/lib/horror2d/text-ai';
import type { ReferenceProject } from '../src/lib/horror2d/reference-workflow';

function project(): ReferenceProject {
  return {id:'test',revision:4,updatedAt:100,profile:'landscape',language:'en',durationSec:100,stage:'visual-pending',idea:{title:'The old door',hook:'A knock',thumbnailText:'DOOR'},script:Array.from({length:200},(_,i)=>`word${i}`).join(' '),audio:{key:'a',filename:'narration.wav',mime:'audio/wav',durationSec:100,size:123}};
}

test('AI storyboard uses bounded chunks, covers the entire audio and never mutates the saved project', async()=>{
  const work=project(), snapshot=structuredClone(work), calls:string[]=[], progress:number[]=[];
  const ai:HorrorTextAI={json:async()=>{throw new Error('unexpected');},text:async prompt=>{
    calls.push(prompt);const duration=calls.length===3?10:45;
    return JSON.stringify(Array.from({length:Math.ceil(duration/15)},(_,i)=>({start:i*15,end:Math.min((i+1)*15,duration),location:calls.length===1?'Old house':'Garden',visual:'night',action:'walking',soundEffects:[]})));
  }};
  const output=await generateReferenceStoryboardDraft(work,ai,undefined,(done)=>progress.push(done));
  assert.equal(referenceStoryboardRequestCount(100),3);assert.equal(calls.length,3);assert.deepEqual(progress,[1,2,3]);
  assert.equal(output[0]!.start,0);assert.equal(output.at(-1)!.end,100);
  assert.ok(output.every((shot,i)=>!i || Math.abs(shot.start-output[i-1]!.end)<.001));
  assert.match(calls[1]!,/Old house/);assert.doesNotMatch(calls[0]!,/word199/);
  assert.deepEqual(work,snapshot);
});

test('invalid or cancelled AI parts return no partial storyboard and do not call later parts', async()=>{
  const work=project(), before=structuredClone(work);let calls=0;
  const invalid:HorrorTextAI={json:async()=>{throw new Error('unexpected');},text:async()=>{calls++;return 'invalid output';}};
  await assert.rejects(generateReferenceStoryboardDraft(work,invalid),/JSON/);assert.equal(calls,1);assert.deepEqual(work,before);
  const ctrl=new AbortController();calls=0;
  const cancelled:HorrorTextAI={json:async()=>{throw new Error('unexpected');},text:async()=>{calls++;ctrl.abort();return '[]';}};
  await assert.rejects(generateReferenceStoryboardDraft(work,cancelled,ctrl.signal),{name:'AbortError'});assert.equal(calls,1);assert.deepEqual(work,before);
});
