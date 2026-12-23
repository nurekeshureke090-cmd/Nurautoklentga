import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { generateHorrorPiperVoice } from '../src/lib/horror2d/piper-voice';
import { loadPiperChunks } from '../src/lib/horror2d/piper-store';
import { loadArchivedAudio, loadAudio, replaceAudioPreservingPrevious, saveAudio } from '../src/lib/horror2d/store';

class TestReader {
  result: string | null = null; error: Error | null = null;
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) { void blob.arrayBuffer().then(b => { this.result=`data:audio/wav;base64,${Buffer.from(b).toString('base64')}`;this.onload?.();}); }
}
(globalThis as any).FileReader=TestReader;
const wav=()=>{const bytes=new Uint8Array(60);bytes.set(Buffer.from('RIFF'),0);bytes.set(Buffer.from('WAVE'),8);return new Blob([bytes]);};

test('Horror Piper saves chunks, stops at a safe boundary, resumes only exact script and never calls AI Studio',async()=>{
  const previous=(globalThis as any).AudioContext;
  (globalThis as any).AudioContext=class {async close(){}async decodeAudioData(){const data=new Float32Array(80);return {sampleRate:8000,length:80,numberOfChannels:1,getChannelData:()=>data};}};
  const script=('A door opens quietly. ').repeat(70),project='horror-piper-test',ctrl=new AbortController();let calls=0;
  const synth=async()=>{calls++;return wav();};
  try {
    await assert.rejects(generateHorrorPiperVoice(project,script,ctrl.signal,msg=>{if(msg.includes('1/') && msg.includes('saqlandi'))ctrl.abort();},synth),{name:'AbortError'});
    const saved=await loadPiperChunks(project,script.trim());assert.equal(saved.length,1);assert.equal(calls,1);
    const result=await generateHorrorPiperVoice(project,script,new AbortController().signal,()=>{},synth);
    assert.ok(result.duration>0);assert.ok(result.bytes.length>44);
    const all=await loadPiperChunks(project,script.trim());assert.ok(all.length>1);assert.equal(calls,all.length);
    assert.equal((await loadPiperChunks(project,script.trim()+' changed')).length,0);
    assert.equal((await loadPiperChunks('different-project',script.trim())).length,0);
    await generateHorrorPiperVoice(project,script,new AbortController().signal,()=>{},async()=>{throw new Error('saved chunks should resume');});
  } finally {if(previous)(globalThis as any).AudioContext=previous;else Reflect.deleteProperty(globalThis,'AudioContext');}
});

test('replacing voice archives the previous audio and does not alter other projects',async()=>{
  const old={bytes:new Uint8Array([1,2,3]),mimeType:'audio/wav'}, other={bytes:new Uint8Array([9]),mimeType:'audio/mp3'};
  await saveAudio('piper-old',old);await saveAudio('piper-other',other);
  const next={bytes:new Uint8Array([4,5]),mimeType:'audio/wav'};
  await replaceAudioPreservingPrevious('piper-old',next,old);
  assert.deepEqual(await loadAudio('piper-old'),next);assert.deepEqual(await loadAudio('piper-other'),other);
  assert.deepEqual(await loadArchivedAudio('piper-old'),[old]);assert.deepEqual(await loadArchivedAudio('piper-other'),[]);
  const inMemoryOnly={bytes:new Uint8Array([7]),mimeType:'audio/wav'};
  await replaceAudioPreservingPrevious('piper-old',old,inMemoryOnly);
  const archived=await loadArchivedAudio('piper-old');assert.equal(archived.length,3);
  assert.ok(archived.some(a=>a.bytes[0]===7));assert.ok(archived.some(a=>a.bytes[0]===4));
});

test('suspense pacing has distinct saved chunks, preserves all words and adds pauses', async () => {
  const { suspenseChunks, generateHorrorPiperSample } = await import('../src/lib/horror2d/piper-voice');
  const previous=(globalThis as any).AudioContext;
  (globalThis as any).AudioContext=class {async close(){} async decodeAudioData(){const data=new Float32Array(80);return {sampleRate:8000,length:80,numberOfChannels:1,getChannelData:()=>data};}};
  const text='The rain stopped. Someone whispered. The door opened.';
  const id='paced-separate', ctrl=new AbortController();
  try {
    assert.deepEqual(suspenseChunks(text),['The rain stopped.','Someone whispered.','The door opened.']);
    const long=`${'word '.repeat(150)}end.`;
    assert.equal(suspenseChunks(long).join(' '),long.trim());
    assert.ok(suspenseChunks(long).every(chunk => chunk.length <= 240));
    let normalCalls=0, pacedCalls=0;
    const normal=await generateHorrorPiperVoice(id,text,ctrl.signal,()=>{},async()=>{normalCalls++;return wav();},'normal');
    const paced=await generateHorrorPiperVoice(id,text,ctrl.signal,()=>{},async()=>{pacedCalls++;return wav();},'suspense');
    assert.equal(normalCalls,1);assert.equal(pacedCalls,3);assert.ok(paced.duration > normal.duration + 1);
    assert.equal((await loadPiperChunks(id,text)).length,1);
    assert.equal((await loadPiperChunks(id,text,'suspense')).length,3);
    await generateHorrorPiperVoice(id,text,ctrl.signal,()=>{},async()=>{throw new Error('must resume');},'suspense');
    let sampleCalls=0;
    const sample=await generateHorrorPiperSample('suspense',ctrl.signal,()=>{},async()=>{sampleCalls++;return wav();});
    assert.equal(sampleCalls,3);assert.ok(sample.duration>1.3);
    assert.equal((await loadPiperChunks('', 'The rain stopped suddenly. Behind the old door, someone was breathing. Then, in the darkness, a voice whispered her name.','suspense')).length,0);
  } finally {if(previous)(globalThis as any).AudioContext=previous;else Reflect.deleteProperty(globalThis,'AudioContext');}
});
