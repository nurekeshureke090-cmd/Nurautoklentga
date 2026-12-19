import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beatAt, planBeats } from '../src/lib/documentary2d/engine';

test('2D plan covers voice duration and preserves every word in order', () => {
  const script='Rome was once a city. Over time it grew into an empire.';
  for (const pace of ['fast','standard','calm'] as const) {
    const beats=planBeats(script,17,pace);
    assert.equal(beats.map(b=>b.text).join(' '),script);
    assert.equal(beats[0]?.start,0);assert.equal(beats.at(-1)?.end,17);
    beats.forEach((b,i)=>{ assert.ok(b.end>b.start);if(i)assert.equal(beats[i-1]?.end,b.start); });
    assert.equal(beatAt(beats,17),beats.at(-1));
  }
});
test('2D planner rejects empty, invalid and excessive inputs', () => {
  assert.throws(()=>planBeats('',10,'fast'));assert.throws(()=>planBeats('hello',0,'fast'));assert.throws(()=>planBeats('hello',301,'fast'));assert.throws(()=>planBeats('word '.repeat(1501),10,'fast'));
});

test('history mode adds The History of title and historical scenes without changing general mode', async () => {
  const {historyTitle}=await import('../src/lib/documentary2d/engine');
  assert.equal(historyTitle('  Japan  '),'The History of Japan');
  assert.equal(historyTitle('The History of Rome'),'The History of Rome');
  assert.equal(historyTitle('  '),'');
  assert.equal(historyTitle('The History of'),'');
  const history=planBeats('One two three four five six',12,'fast','history');
  assert.deepEqual(history.slice(0,3).map(x=>x.scene),['ancient_city','history_map','palace']);
  assert.equal(history.map(x=>x.text).join(' '),'One two three four five six');
  assert.equal(planBeats('One two three',10,'fast','general')[0]?.scene,'room');
});


test('history scenes draw with the requested title in the opening only', async () => {
  const { drawFrame }=await import('../src/lib/documentary2d/engine');
  const labels:string[]=[];
  const noop=()=>{};
  const context=new Proxy({fillText:(text:string)=>labels.push(text),createRadialGradient:()=>({addColorStop:noop})}, {get(target,key){return Reflect.get(target,key) ?? noop;},set(target,key,value){return Reflect.set(target,key,value);}}) as unknown as CanvasRenderingContext2D;
  const beats=planBeats('A short history of Japan and Rome',9,'fast','history');
  drawFrame(context,beats,0,1280,720,'The History of Japan');
  assert.deepEqual(labels,['The History of Japan']);
  labels.length=0;
  for (const beat of beats) drawFrame(context,beats,beat.start+2.1,1280,720,'The History of Japan');
  assert.deepEqual(labels,[]);
});
