import test from 'node:test';
import assert from 'node:assert/strict';
import { ThumbnailService } from '../src/modules/thumbnail/thumbnail.service.js';

test('thumbnail concept disables long provider rate-limit retries', async () => {
  let options: any;
  const client = { generateJSON: async (_system: string, _prompt: string, value: any) => {
    options = value;
    return { thumbnail: { concept: 'A concept', prompt: 'A castle', colors: {}, textOverlay: {}, visualElements: {}, composition: {} } };
  } };
  const service = new ThumbnailService(client as any);
  const data = { idea: { title: 'A story' }, research: { videos: [] }, analysis: { successfulPatterns: [], contentGaps: [] } } as any;
  const result = await service.generateThumbnail(data);
  assert.equal(options.retryRateLimit, false);
  assert.equal(result.thumbnail.prompt, 'A castle');
});

test('all server thumbnail concept routes anchor named brands without leaking them into unrelated topics', async () => {
  const captured: any[] = [];
  const service = new ThumbnailService({ generateJSON: async (_system: string, prompt: string, options: any) => {
    captured.push({ prompt, fallback: options.pollinationsPrompt.userPrompt });
    return { thumbnail: { concept: 'Concept', prompt: 'Scene', colors: {}, textOverlay: {}, visualElements: {}, composition: {} } };
  } } as any);
  const request = { idea: { title: 'The Entire History of Coca-Cola' }, research: { niche: 'vault_verse', videos: [] }, analysis: { successfulPatterns: [], contentGaps: [] } } as any;
  await service.generateThumbnail(request);
  for (const text of [captured[0].prompt, captured[0].fallback]) {
    assert.match(text, /Coca-Cola contour bottle/);
    assert.match(text, /red-and-white Coca-Cola label/);
    assert.match(text, /brand or product/i);
  }
  request.idea.title = 'The history of ancient Egypt';
  await service.generateThumbnail(request);
  assert.doesNotMatch(captured[1].prompt, /Coca-Cola/);
  assert.doesNotMatch(captured[1].fallback, /Coca-Cola/);
});


test('cinematic horror rules reach normal and fallback concepts, without affecting standard topics', async () => {
  const calls:any[]=[];
  const service=new ThumbnailService({generateJSON:async (system:string,prompt:string,options:any)=>{
    calls.push({system,prompt,fallback:options.pollinationsPrompt.userPrompt});
    return {thumbnail:{concept:'A window at night',prompt:'A woman sees a figure',textOverlay:{primary:'UNWANTED',secondary:'TEXT'}}};
  }} as any);
  const request={idea:{title:'The Stranger at the Window',thumbnailStyle:'cinematic-horror'},research:{niche:'vault_verse',videos:[]},analysis:{successfulPatterns:[],contentGaps:[]}} as any;
  const result=await service.generateThumbnail(request);
  for(const text of [calls[0].prompt,calls[0].fallback]){
    assert.match(text,/cinematic and story-specific/);assert.match(text,/deep midnight navy/);
    assert.match(text,/No captions, headline/);assert.doesNotMatch(text,/BRIGHT, FULL-COLOUR|BRIGHT full-colour/);
  }
  assert.equal(result.thumbnail.textOverlay.primary,'');assert.equal(result.thumbnail.textOverlay.secondary,'');
  assert.match(result.thumbnail.prompt,/cinematic hand-painted 2D animated horror/);assert.match(result.thumbnail.prompt,/A woman sees a figure/);
  request.idea.thumbnailStyle='standard';request.research.niche='horror';
  const normal=await service.generateThumbnail(request);
  assert.match(calls[1].prompt,/BRIGHT, FULL-COLOUR/);assert.equal(normal.thumbnail.textOverlay.primary,'UNWANTED');
  delete request.idea.thumbnailStyle;
  await service.generateThumbnail(request);assert.match(calls[2].prompt,/deep midnight navy/);
});
