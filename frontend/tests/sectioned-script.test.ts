import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { webcrypto } from 'node:crypto';
import { scriptApi } from '../src/lib/api';
import { combineScriptSections, scriptSectionPlan } from '../src/lib/sectioned-script';
import type { Script } from '../src/types';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
}
const initialFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = initialFetch; for (const key of ['window', 'localStorage', 'sessionStorage']) Reflect.deleteProperty(globalThis, key); });
function setup() {
  const local = storage(), session = storage();
  Object.assign(globalThis, { localStorage: local, sessionStorage: session, window: { localStorage: local, crypto: webcrypto, location: { origin: 'https://example.test' } } });
}
function chapter(text: string): Script {
  return { title: 'Topic', hook: '', structure: [{ part: 1, timecode: '', type: 'story', content: '', visual: 'scene', audio: text, tone: '' }], metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 120, tone: '', difficulty: 'Medium', productionTips: [] } };
}

test('duration plans adapt to selected minutes and niche, within serverless request budgets', () => {
  assert.deepEqual(scriptSectionPlan(4, '2D Animation'), []);
  for (const [minutes, count] of [[5,2],[6,2],[10,3],[15,4],[20,5]]) {
    const plan = scriptSectionPlan(minutes!, '2D Animation');
    assert.equal(plan.length, count); assert.ok(plan.every(p => p.minutes <= 4));
    assert.ok(Math.abs(plan.reduce((s,p)=>s+p.targetWords,0)-minutes!*120) <= count!);
  }
  assert.ok(scriptSectionPlan(10, 'history')[0]!.targetWords > scriptSectionPlan(10, '2D Animation')[0]!.targetWords);
});

test('section merger preserves all spoken words, fact checks, order and actual word count', () => {
  const pieces = Array.from({length: 45}, (_, i) => chapter(`part${i} second word`));
  pieces[0]!.factCheck = ['Check a']; pieces[44]!.factCheck = ['Check b'];
  const result = combineScriptSections('Selected', pieces, 120);
  assert.equal(result.title, 'Selected'); assert.ok(result.structure.length <= 30);
  assert.equal(result.metadata.wordCount, 135);
  assert.equal(result.structure.map(p => p.audio).join(' ').replace(/\s+/g, ' '), pieces.flatMap(p=>p.structure.map(x=>x.audio)).join(' '));
  assert.deepEqual(result.factCheck, ['Check a', 'Check b']);
  assert.throws(() => combineScriptSections('Topic', [chapter('x'.repeat(10001))], 120), /kesilmasligi/);
});

test('long generation saves completed sections, stops on timeout, then resumes without replaying them', async () => {
  setup(); let saved: Script[] = []; const calls: any[] = []; let failed = false;
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body)); calls.push(body);
    const section = body.section;
    if (section.index === 2 && !failed) { failed = true; return Response.json({success:false, message:'timeout, xarajat bo‘lishi mumkin'}, {status:504}); }
    const text = Array.from({length: section.index === 1 ? 150 : 400}, (_, i) => `s${section.index}w${i}`).join(' ');
    return Response.json({ success:true, data:{script:chapter(text)} });
  };
  const idea = {title:'Nvidia history'} as any, research = {niche:'2D Animation'} as any, analysis = {} as any;
  await assert.rejects(() => scriptApi.generate(idea, research, analysis, 10, 'en', { onSection: async sections => {saved = sections;} }), /2\/3-qism/);
  assert.equal(calls.length, 2); assert.equal(saved.length, 1); assert.equal(calls[0].section.targetWords, 400);
  assert.ok(calls[1].section.targetWords > 400); assert.match(calls[1].section.previousNarration, /s1w0/);
  const result = await scriptApi.generate(idea, research, analysis, 10, 'en', { resumeSections: saved, onSection: async sections => {saved = sections;} });
  assert.deepEqual(calls.map(c=>c.section.index), [1,2,2,3]);
  assert.equal(saved.length, 3); assert.equal(result.script.metadata.wordCount, 950);
  assert.match(result.script.structure.map(p=>p.audio).join(' '), /s1w0/);
  assert.match(result.script.structure.map(p=>p.audio).join(' '), /s3w399/);
});

test('unconfigured short generation stays a single request', async () => {
  setup(); let calls=0;
  globalThis.fetch=async (_url, options)=>{ calls++; const body=JSON.parse(String(options?.body)); assert.equal(body.section, undefined); return Response.json({success:true,data:{script:chapter('a short story')}}); };
  await scriptApi.generate({title:'Topic'} as any, {niche:'history'} as any, {} as any, 3, 'en');
  assert.equal(calls,1);
});

test('mechanical narration checks catch production directions and repeated sections', async () => {
  const { narrationQualityIssues } = await import('../src/lib/sectioned-script');
  assert.match(narrationQualityIssues('In 2D terms, imagine a diagram of a company.').join(' '), /kadr/);
  assert.match(narrationQualityIssues('In a calm corporate process animation, a file moves.').join(' '), /kadr/);
  const text = Array.from({length: 70}, (_, i) => `word${i}`).join(' ');
  assert.match(narrationQualityIssues(text, text).join(' '), /takrorlayapti/);
  assert.deepEqual(narrationQualityIssues('The battle took place near the city.', 'An unrelated account of an earlier event.'), []);
});

test('a repeated or stage-directed Wiki section stops before it overwrites saved chapters', async () => {
  setup(); let calls = 0, saved: Script[] = [];
  globalThis.fetch = async () => {
    calls++;
    const audio = calls === 1 ? Array.from({length: 75}, (_, i) => `term${i}`).join(' ') : 'In 2D terms, imagine a diagram of the company.';
    return Response.json({success: true, data: {script: chapter(audio)}});
  };
  const wiki = {query:'Topic', fetchedAt:'2026-01-01', articles:[{pageId:1,title:'Topic',url:'https://en.wikipedia.org/?curid=1',extract:'x'.repeat(100)}]};
  await assert.rejects(scriptApi.generate({title:'Topic'} as any, {niche:'2D Animation', wikipedia:wiki} as any, {} as any, 10, 'en', {onSection: async sections => { saved = sections; }}), /kadr/);
  assert.equal(calls, 2); assert.equal(saved.length, 1);
  assert.match(saved[0]!.structure[0]!.audio, /term0/);
});

test('narration rejects meta commentary addressed to the user about provided excerpts', async () => {
  const { narrationQualityIssues } = await import('../src/lib/sectioned-script');
  assert.ok(narrationQualityIssues('Based on the provided excerpts, we cannot confirm what happened.').length);
  assert.equal(narrationQualityIssues('The fire spread through London in the early hours of Sunday.').length,0);
});

test('quality repair asks consent and retries only the rejected section, preserving saved parts', async () => {
  setup(); const calls: any[] = []; let saved: Script[] = []; let approvals = 0;
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body)); calls.push(body);
    const index = body.section.index;
    const text = index === 2 && !body.qualityRepair
      ? 'Based on the provided excerpts, we cannot confirm what happened.'
      : Array.from({length:80}, (_, i) => `section${index}word${i}`).join(' ');
    return Response.json({success:true,data:{script:chapter(text)}});
  };
  const idea={title:'The London Fire'} as any, research={niche:'2D Animation'} as any;
  const result=await scriptApi.generate(idea,research,{} as any,10,'en',{
    onSection:async sections=>{saved=sections;},
    onQualityRetry:issues=>{approvals++; assert.match(issues.join(' '),/manbalarni/); assert.equal(saved.length,1); return true;},
  });
  assert.deepEqual(calls.map(c=>[c.section.index,!!c.qualityRepair]),[[1,false],[2,false],[2,true],[3,false]]);
  assert.equal(approvals,1); assert.equal(saved.length,3);
  assert.match(result.script.structure.map(p=>p.audio).join(' '),/section1word0/);
  assert.doesNotMatch(result.script.structure.map(p=>p.audio).join(' '),/provided excerpts/);
});

test('quality repair needs consent, is limited to one, and never retries provider errors', async () => {
  setup(); let calls=0, approvals=0;
  const invalid=()=>Response.json({success:true,data:{script:chapter('Based on the provided excerpts, we cannot confirm what happened.')}});
  globalThis.fetch=async()=>{calls++;return invalid();};
  const args=[{title:'Topic'} as any,{niche:'2D Animation'} as any,{} as any,10,'en'] as const;
  await assert.rejects(()=>scriptApi.generate(...args,{onQualityRetry:()=>{approvals++;return false;}}),/manbalarni/);
  assert.equal(calls,1); assert.equal(approvals,1);
  calls=0; approvals=0;
  await assert.rejects(()=>scriptApi.generate(...args,{onQualityRetry:()=>{approvals++;return true;}}),/manbalarni/);
  assert.equal(calls,2); assert.equal(approvals,1);
  calls=0; approvals=0;
  globalThis.fetch=async()=>{calls++; return Response.json({success:false,message:'timeout'}, {status:504});};
  await assert.rejects(()=>scriptApi.generate(...args,{onQualityRetry:()=>{approvals++;return true;}}),/timeout/);
  assert.equal(calls,1); assert.equal(approvals,0);
});
