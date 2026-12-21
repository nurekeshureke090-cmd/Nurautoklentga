import test from 'node:test';
import assert from 'node:assert/strict';
import { vaultBeats, vaultFlowItems, vaultSourceUrls } from '../src/lib/vault-documentary';
import { defaultFlowStyleForNiche } from '../src/lib/flow-extension';
import { buildFlowResults } from '../src/lib/flow-media-results';
import { buildSynchronizedTimeline, frameRange, scriptSignature } from '../src/lib/synchronized-timeline';
import { buildVisualTargets } from '../src/lib/visual-alignment';
import { newStudioWork, studioWorkFromMarket } from '../src/lib/unified-studio';
import type { Script, VoiceoverResponse } from '../src/types';

const narration='The banker stood beside the river while the city prepared for a decision nobody wanted to make. Then the market opened and the coins moved from one hand to another as the crowd watched. The records do not explain what happened next.';
const script:Script={title:'Story',hook:'',structure:[{part:1,timecode:'',type:'story',content:'story',visual:'river',audio:narration,tone:'calm'}],metadata:{totalDuration:'',wordCount:0,estimatedWordsPerMinute:120,tone:'',difficulty:'Easy',productionTips:[]}};
const voice:VoiceoverResponse={parts:[{part:1,text:narration,audioUrl:'a',audioPath:'',voice:'v',language:'en',format:'mp3',size:1}],totalParts:1,totalSize:1,language:'en',generatedAt:''};

test('2D Animation uses its own 2D style without changing realistic history',()=>{
  assert.match(defaultFlowStyleForNiche('vault_verse'),/Documentary 2D illustration/);
  assert.match(defaultFlowStyleForNiche('history'),/Photorealistic/);
  const settings={language:'en' as const,voice:'v',rate:0,pitch:0,volume:0};
  const old=newStudioWork('old',settings,'custom'); const work=studioWorkFromMarket('new',settings,defaultFlowStyleForNiche('vault_verse'),'vault_verse',{} as any,{} as any,{} as any,{days:30,publishedAfter:'a',publishedBefore:'b',channelCount:1,averageChannelViews:1});
  assert.equal(work.durationMinutes,10); assert.equal(old.style,'custom'); assert.equal(old.durationMinutes,5);
});
test('beat prompts preserve all narration and share timed matching metadata',async()=>{
  const beats=vaultBeats(narration); assert.equal(beats.join(' '),narration); assert.ok(beats.length>=2);
  const items=vaultFlowItems(script); assert.deepEqual(items.map(i=>i.beatText),beats); assert.ok(items.every(i=>i.prompt.includes(i.beatText!)));
  const media=new Map(items.map(i=>[i.id,{id:i.id,base64:'YQ==',mimeType:'image/png',isVideo:false}]));
  const result=buildFlowResults(items,media,script); result.sourceKind='script';result.scriptSignature=scriptSignature(script);result.orderVerified=true;result.complete=true;
  assert.deepEqual(result.images[0]?.shotNarrations,beats);
  const timeline=await buildSynchronizedTimeline(script,voice,result,async()=>100,x=>x,x=>x);
  assert.deepEqual(timeline.frames.map(f=>f.voiceText),beats);
  assert.equal(timeline.frames[0]!.durationSec,100 * beats[0]!.split(' ').length / narration.split(' ').length);
  const end=timeline.frames.at(-1)!; const last=frameRange(end.startSec,end.durationSec,25); assert.equal(last.from+last.durationInFrames,2500);
  assert.deepEqual(buildVisualTargets(result,script,voice).map(t=>t.text),beats);
  result.images[0]!.shotNarrations![0]='wrong';
  await assert.rejects(()=>buildSynchronizedTimeline(script,voice,result,async()=>100,x=>x,x=>x),/mos emas/);
  assert.throws(()=>buildVisualTargets(result,script,voice),/mos emas/);
});
test('sources are user-supplied HTTPS links; invalid credentials and schemes are rejected',()=>{
  assert.deepEqual(vaultSourceUrls('https://example.org/a\nhttps://example.org/a'),['https://example.org/a']);
  assert.throws(()=>vaultSourceUrls('https://user:password@example.org/'),/havola/);
  assert.throws(()=>vaultSourceUrls('javascript:alert(1)'),/havola/);
  assert.throws(()=>vaultSourceUrls(Array(9).fill('https://example.org').join('\n')),/8/);
});

test('source material is optional, and provided links and notes are validated without claiming verification', async () => {
  const { vaultSourceMaterial } = await import('../src/lib/vault-documentary');
  assert.deepEqual(vaultSourceMaterial('', ''), { sources: [], evidence: '' });
  assert.deepEqual(vaultSourceMaterial('', 'short note'), { sources: [], evidence: 'short note' });
  assert.throws(() => vaultSourceMaterial('http://example.org/story', ''), /havola/);
  assert.throws(() => vaultSourceMaterial('', 'x'.repeat(6001)), /6000/);
  const evidence = 'According to the supplied report, this particular case involves the following alleged events.';
  assert.deepEqual(vaultSourceMaterial('https://example.org/story', evidence), { sources: ['https://example.org/story'], evidence });
});
