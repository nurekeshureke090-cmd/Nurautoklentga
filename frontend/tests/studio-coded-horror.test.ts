import test from 'node:test';
import assert from 'node:assert/strict';
import { codedHorrorShots, codedHorrorCues, codedNarrationChunks, mixCodedHorrorAudio, prepareCodedHorror } from '../src/lib/horror2d/studio-coded';
import { newStudioWork } from '../src/lib/unified-studio';
import type { HorrorTextAI } from '../src/lib/horror2d/text-ai';

function fixture() {
  const work=newStudioWork('test-horror',{language:'en',voice:'v',rate:0,pitch:0,volume:0},'');
  work.niche='horror';work.durationMinutes=1;
  work.script={title:'The door',hook:'A knock',structure:[{part:1,audio:'He walked to the door.',content:''},{part:2,audio:'A ghost screamed!',content:''}]} as any;
  work.voiceover={parts:[{part:2,text:'A ghost screamed!',audioUrl:'data:audio/wav;base64,Ag==',chunks:1},{part:1,text:'He walked to the door.',audioUrl:'data:audio/wav;base64,AQ==',chunks:1}]} as any;
  work.media=[{id:'saved',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}] as any;
  return work;
}

test('voice identity and chunks are checked in script order, with no mutation',()=>{
  const work=fixture(),original=structuredClone(work);
  assert.deepEqual(codedNarrationChunks(work).map(x=>x.part),[1,2]);
  assert.deepEqual(work,original);
  work.voiceover!.parts[0]!.text='Another story';assert.throws(()=>codedNarrationChunks(work),/mos emas/);
  work.voiceover!.parts[0]!.text='A ghost screamed!';work.voiceover!.parts[0]!.chunks=2;
  assert.throws(()=>codedNarrationChunks(work),/bo‘laklari/);
  work.voiceover!.parts[0]!.audioChunks=['data:audio/wav;base64,Ag=='];assert.throws(()=>codedNarrationChunks(work),/to‘liq emas/);
});

test('decoded timing covers selected duration without truncating and checks part order',()=>{
  const work=fixture(), plan=codedHorrorShots(work,[{part:1,duration:20},{part:2,duration:25}],[]);
  assert.equal(plan.narrationDuration,45);assert.equal(plan.shots.at(-1)!.end,60);
  assert.ok(plan.shots.every((shot,i)=>shot.end>shot.start && (!i || Math.abs(shot.start-plan.shots[i-1]!.end)<1e-7)));
  assert.ok(plan.shots.filter(s=>s.start>=45).every(s=>s.end-s.start<=4));
  assert.throws(()=>codedHorrorShots(work,[{part:1,duration:30},{part:2,duration:31}],[]),/kesilmaydi/);
  assert.throws(()=>codedHorrorShots(work,[{part:2,duration:30},{part:1,duration:30}],[]),/noto‘g‘ri/);
});

test('automatic cue mix is separate and bounded',()=>{
  const cues=codedHorrorCues([{start:1,end:2,kind:'insert',insert:{kind:'door'}},{start:4,end:5,kind:'room',vfx:['shake']}]);
  assert.deepEqual(cues.map(c=>c.kind),['door','whoosh','impact','scream']);
  const voice=new Float32Array(8000*6).fill(.1), copy=voice.slice();
  const mixed=mixCodedHorrorAudio(voice,8000,cues);
  assert.deepEqual(voice,copy);assert.notDeepEqual(mixed,copy);assert.ok(mixed.every(v=>v>=-1 && v<=1));
  const limited=mixCodedHorrorAudio(new Float32Array(8000*6),8000,cues,1.1);assert.ok(limited.slice(8800).every(v=>v===0));
});

test('preparation uses only saved audio and selected AI, respects consent and keeps work untouched',async()=>{
  const work=fixture(),original=structuredClone(work);const old=(globalThis as any).AudioContext;let calls=0,closed=0,aiCalls=0;
  (globalThis as any).AudioContext=class {sampleRate=8000;async close(){closed++;}async decodeAudioData(){const samples=new Float32Array(8000*20).fill(.1);return {sampleRate:8000,duration:20,length:samples.length,numberOfChannels:1,getChannelData:()=>samples};}};
  const get=async (input:any)=>{calls++;assert.match(String(input),/^data:audio/);return new Response(new Uint8Array([1]));};
  const ai:HorrorTextAI={text:async()=>'',json:async()=>{aiCalls++;return [{name:'Ada',role:'hero',gender:'female'},{name:'Ghost',role:'ghost',gender:'female'}] as any;}};
  try {
    await assert.rejects(prepareCodedHorror(work,ai,new AbortController().signal,()=>{},get,()=>false),{name:'AbortError'});
    assert.equal(aiCalls,0);assert.equal(calls,2);
    const result=await prepareCodedHorror(work,ai,new AbortController().signal,()=>{},get,seconds=>{assert.equal(seconds,20);return true;});
    assert.equal(aiCalls,1);assert.equal(result.duration,60);assert.equal(result.narrationDuration,40);
    assert.equal(result.audio.mimeType,'audio/wav');assert.equal(result.project.shots.at(-1)!.end,60);
    assert.equal(result.project.cast.find(c=>c.role==='ghost')!.heightScale,1.36);
    assert.equal(closed,2);assert.deepEqual(work,original);
    const ctrl=new AbortController();ctrl.abort();await assert.rejects(prepareCodedHorror(work,ai,ctrl.signal,()=>{},get),{name:'AbortError'});assert.equal(aiCalls,1);
  } finally {if(old)(globalThis as any).AudioContext=old;else Reflect.deleteProperty(globalThis,'AudioContext');}
});
