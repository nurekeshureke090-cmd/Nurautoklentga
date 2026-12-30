import test from 'node:test';
import assert from 'node:assert/strict';
import { aiApi } from '../src/lib/api';
import { createHorrorTextAI, parseHorrorJson, type HorrorTextAI } from '../src/lib/horror2d/text-ai';
import { generateHorrorIdeas, generateHorrorScript, generateOutline } from '../src/lib/horror2d/ai';
import { planCast } from '../src/lib/horror2d/storyboard';
import { HORROR_SUBGENRES } from '../src/lib/horror2d/types';

test('server choice calls the server only and parses array output', async () => {
  const original = aiApi.horrorText;
  let calls = 0;
  aiApi.horrorText = async (prompt, tokens) => { calls++; assert.equal(prompt,'test'); assert.equal(tokens,600); return '```json\n[{"name":"A"}]\n```'; };
  try {
    const provider = createHorrorTextAI('server',()=>{});
    assert.deepEqual(await provider.json('test',600),[{name:'A'}]);
    assert.equal(calls,1);
    assert.throws(()=>parseHorrorJson('not json'),/JSON/);
  } finally { aiApi.horrorText = original; }
});

test('local mode does not silently call server when cancelled or WebGPU is unavailable', async () => {
  const original = aiApi.horrorText; let calls = 0;
  aiApi.horrorText = async () => { calls++; return 'server answer'; };
  try {
    const provider = createHorrorTextAI('local',()=>{});
    const aborted = new AbortController(); aborted.abort();
    await assert.rejects(provider.text('test',600,aborted.signal), /Bekor qilindi/);
    await assert.rejects(provider.text('test',600), /WebGPU/);
    assert.equal(calls,0);
  } finally { aiApi.horrorText = original; }
});

test('ideas, outline, script and cast use the selected injected provider', async () => {
  const requests:string[]=[];
  const ai:HorrorTextAI = {
    async text(prompt) { requests.push('text'); return Array.from({length: 40}, (_,i)=>`Witness ${i} found another mark on the empty platform.`).join(' '); },
    async json<T>(prompt:string) {
      if (prompt.includes('brand-new')) { requests.push('ideas'); return HORROR_SUBGENRES.map(subgenre=>({subgenre,format:'film',title:'A Story',hook:'A strange voice',twistHint:'A surprise'})) as T; }
      if (prompt.includes('List the 1 to 4')) { requests.push('cast'); return [{name:'Ravi',role:'hero',gender:'male'},{name:'Nita',role:'side',gender:'female'}] as T; }
      requests.push('outline'); return Array.from({length:3},(_,i)=>({label:'beat',text:`A strange voice exposes clue ${i}.`})) as T;
    },
  };
  const ideas=await generateHorrorIdeas('en',ai); assert.equal(ideas.length,10);
  const idea=ideas[0]!;
  const outline=await generateOutline(idea,'film',3,'en',ai); assert.equal(outline.length,3);
  const script=await generateHorrorScript(idea,outline,3,'en',ai); assert.ok(script.length>200);
  assert.equal((await planCast(idea,script,'en',ai)).length,2);
  assert.deepEqual(requests,['ideas','outline','text','cast']);
});

test('provider failure does not replace existing frames with a guessed cast', async()=>{
  const ai:HorrorTextAI={ text:async()=>'',json:async()=>{throw new Error('provider down');} };
  const idea={subgenre:'family_secret' as const,format:'film' as const,title:'Door',hook:'Door opens',twistHint:''};
  await assert.rejects(planCast(idea,'A story','en',ai),/provider down/);
});

test('cast accepts one character and common AI response envelopes without adding characters', async () => {
  const idea={subgenre:'family_secret' as const,format:'film' as const,title:'Door',hook:'Door opens',twistHint:''};
  let calls=0;
  const ai:HorrorTextAI={text:async()=>'',json:async <T>()=>{calls++;return {characters:[{name:'Harbans Singh',role:'HERO',gender:'Male'}]} as T;}};
  const cast=await planCast(idea,'Harbans waits alone.','en',ai);
  assert.equal(calls,1);assert.equal(cast.length,1);assert.equal(cast[0]?.name,'Harbans Singh');assert.equal(cast[0]?.role,'hero');
});

test('invalid AI cast is retried once; provider failures and abort are not hidden', async () => {
  const { HorrorJsonError }=await import('../src/lib/horror2d/text-ai');
  const idea={subgenre:'family_secret' as const,format:'film' as const,title:'Door',hook:'Door opens',twistHint:''};
  let calls=0, retries=0;
  const ai:HorrorTextAI={text:async()=>'',json:async <T>()=>{calls++;if(calls===1)throw new HorrorJsonError();return {cast:[{name:'Mina',role:'side',gender:'female'}]} as T;}};
  const cast=await planCast(idea,'Mina waits.','en',ai,undefined,()=>retries++);
  assert.equal(calls,2);assert.equal(retries,1);assert.equal(cast[0]?.role,'hero');
  let empties=0;
  const empty:HorrorTextAI={text:async()=>'',json:async <T>()=>{empties++;return [] as T;}};
  await assert.rejects(planCast(idea,'Story','en',empty),/ikki urinishda/);assert.equal(empties,2);
  const abort=new AbortController(); abort.abort();
  await assert.rejects(planCast(idea,'Story','en',empty,abort.signal),{name:'AbortError'});assert.equal(empties,2);
});

test('cast uses the complete short story or samples beginning, middle and end of long stories', async () => {
  const { castStoryExcerpt }=await import('../src/lib/horror2d/storyboard');
  const short='Opening. '+ 'X'.repeat(3000) +' Ending: Harbans.';
  assert.equal(castStoryExcerpt(short),short);
  const long='START'+ 'A'.repeat(5000) + 'MIDONE'+ 'B'.repeat(5000) + 'MIDTWO'+ 'C'.repeat(5000) + 'THE END';
  const excerpt=castStoryExcerpt(long);assert.match(excerpt,/START/);assert.match(excerpt,/THE END/);assert.match(excerpt,/Excerpt 2\/4/);assert.ok(excerpt.length<13000);
});
