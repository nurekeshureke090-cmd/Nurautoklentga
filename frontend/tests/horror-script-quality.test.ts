import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords, generateHorrorScript, generateOutline, scriptForVoice } from '../src/lib/horror2d/ai';
import type { HorrorTextAI } from '../src/lib/horror2d/text-ai';
import type { HorrorIdea, HorrorBeat } from '../src/lib/horror2d/types';

const idea:HorrorIdea={subgenre:'night_shift',format:'film',title:'The Missing Signal',hook:'The receiver transmitted a voice from a sealed room.',twistHint:'The recording leads to a hidden choice.'};
const outline:HorrorBeat[]=Array.from({length:9},(_,i)=>({label:'Beat '+(i+1),text:'A new clue at the station changes decision '+(i+1)+'.'}));
function sample(prompt:string){
  const chapter=Number(/Write only chapter (\d+)/.exec(prompt)?.[1] || 1);
  const goal=Number(/Target (\d+) spoken words/.exec(prompt)?.[1] || 400);
  return Array.from({length:Math.round(goal/10)},(_,i)=>`Witness ${chapter} found document ${i} beside the locked station door.`).join(' ');
}
function provider(text:HorrorTextAI['text']):HorrorTextAI{return {text,json:async()=>{throw new Error('unexpected JSON');}};}

test('30 minute outline requests nine specific causally connected turns', async()=>{
  const ai:HorrorTextAI={text:async()=>'',json:async<T>(prompt:string,tokens:number)=>{
    assert.match(prompt,/two fair clues/);assert.match(prompt,/9-beat/);assert.ok(tokens<3000);
    return outline as T;
  }};
  assert.equal((await generateOutline(idea,'film',30,'en',ai)).length,9);
});
test('long film uses bounded calls, continuity and final-only payoff',async()=>{
  const prompts:string[]=[];
  const script=await generateHorrorScript(idea,outline,30,'en',provider(async(prompt,tokens)=>{
    prompts.push(prompt);assert.ok(tokens<=2600);assert.ok(prompt.length<24000);return sample(prompt);
  }));
  assert.equal(prompts.length,9);
  assert.match(prompts[0]!,/Open in the first two sentences/);
  assert.match(prompts[1]!,/Witness 1 found document/);
  assert.match(prompts[7]!,/DO NOT conclude/);
  assert.match(prompts[8]!,/Resolve the central question/);
  assert.ok(countWords(script)>3400);
});
test('quota interruption resumes from the completed chapter with a different explicitly selected provider',async()=>{
  const key='quota-test';
  const promptNumbers:number[]=[];
  const first=provider(async p=>{const n=Number(/Write only chapter (\d+)/.exec(p)?.[1]);promptNumbers.push(n);if(n===3)throw new Error('HTTP 429');return sample(p);});
  await assert.rejects(generateHorrorScript(idea,outline,30,'en',first,undefined,{checkpointId:key}),/HTTP 429.*2\/9/);
  const second=provider(async p=>{const n=Number(/Write only chapter (\d+)/.exec(p)?.[1]);promptNumbers.push(n);return sample(p);});
  const result=await generateHorrorScript(idea,outline,30,'en',second,undefined,{checkpointId:key});
  assert.deepEqual(promptNumbers,[1,2,3,3,4,5,6,7,8,9]);assert.ok(countWords(result)>3400);
});
test('a short or repetitive response receives a single bounded repair then fails instead of accepting junk',async()=>{
  let calls=0;
  await assert.rejects(generateHorrorScript(idea,outline,30,'en',provider(async()=>{calls++;return 'The same room was cold and quiet. '.repeat(50); })),/sifat tekshiruvidan/);
  assert.equal(calls,2);
});
test('series markers remain ordered across multiple groups',async()=>{
  const series={...idea,format:'series' as const};
  const episodes=Array.from({length:8},(_,i)=>({label:'PART '+(i+1),text:'Clue '+(i+1)}));
  const result=await generateHorrorScript(series,episodes,10,'en',provider(async p=>{
    const goal=Number(/Target (\d+) spoken words/.exec(p)?.[1] || 400);
    const markers=[...p.matchAll(/---PART (\d+)---/g)].map(m=>Number(m[1]));
    return markers.map(n=>'---PART '+n+'---\n'+Array.from({length:Math.round(goal/markers.length/10)},(_,i)=>`Witness ${n} found document ${i} beside the locked station door.`).join(' ')).join('\n');
  }));
  assert.deepEqual([...result.matchAll(/^---PART (\d+)---$/gm)].map(m=>Number(m[1])),[1,2,3,4,5,6,7,8]);
  assert.ok(!scriptForVoice(result).includes('---PART'));
});
