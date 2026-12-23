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
    async text(prompt) { requests.push('text'); return 'A short sentence tells a complete story. '.repeat(80); },
    async json<T>(prompt:string) {
      if (prompt.includes('brand-new')) { requests.push('ideas'); return HORROR_SUBGENRES.map(subgenre=>({subgenre,format:'film',title:'A Story',hook:'A strange voice',twistHint:'A surprise'})) as T; }
      if (prompt.includes('List the 2 to 4')) { requests.push('cast'); return [{name:'Ravi',role:'hero',gender:'male'},{name:'Nita',role:'side',gender:'female'}] as T; }
      requests.push('outline'); return Array.from({length:7},()=>({label:'beat',text:'Someone hears a strange voice.'})) as T;
    },
  };
  const ideas=await generateHorrorIdeas('en',ai); assert.equal(ideas.length,10);
  const idea=ideas[0]!;
  const outline=await generateOutline(idea,'film',3,'en',ai); assert.equal(outline.length,7);
  const script=await generateHorrorScript(idea,outline,3,'en',ai); assert.ok(script.length>200);
  assert.equal((await planCast(idea,script,'en',ai)).length,2);
  assert.deepEqual(requests,['ideas','outline','text','cast']);
});

test('provider failure does not replace existing frames with a guessed cast', async()=>{
  const ai:HorrorTextAI={ text:async()=>'',json:async()=>{throw new Error('provider down');} };
  const idea={subgenre:'family_secret' as const,format:'film' as const,title:'Door',hook:'Door opens',twistHint:''};
  await assert.rejects(planCast(idea,'A story','en',ai),/provider down/);
});
