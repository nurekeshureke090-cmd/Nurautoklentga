import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { thumbnailApi } from '../src/lib/api';
import { newStudioWork, saveStudioWork, loadStudioWork } from '../src/lib/unified-studio';
import { newThumbnailDraft, thumbnailWithImage } from '../src/lib/studio-thumbnail';

const settings = { language: 'en' as const, voice: 'v', rate: 0, pitch: 0, volume: 0 };

test('thumbnail is independent, persists, and replacement keeps earlier artwork', async () => {
  const work = newStudioWork('thumb-test', settings, '');
  const draft = newThumbnailDraft('A documentary');
  assert.equal(draft.textOverlay.primary, 'A documentary');
  assert.equal(draft.imageUrl, undefined);
  const first = { ...work, ...thumbnailWithImage(work, draft, 'data:image/png;base64,YWJj', 'flow'), thumbnailFlowStarted: true };
  await saveStudioWork(first);
  const saved = await loadStudioWork(work.id); assert.ok(saved);
  assert.equal(saved.thumbnail?.imageUrl, 'data:image/png;base64,YWJj');
  assert.equal(saved.thumbnailFlowStarted, true);
  const second = { ...saved, ...thumbnailWithImage(saved, saved.thumbnail!, 'data:image/jpeg;base64,eHl6', 'uploaded') };
  await saveStudioWork(second);
  const result = await loadStudioWork(work.id);
  assert.equal(result?.thumbnail?.imageUrl, 'data:image/jpeg;base64,eHl6');
  assert.equal(result?.thumbnailVersions?.[0]?.imageUrl, 'data:image/png;base64,YWJj');
  assert.equal(result?.thumbnailFlowStarted, true);
  assert.throws(() => thumbnailWithImage(result!, result!.thumbnail!, 'https://example.com/file', 'bad'), /noto‘g‘ri/);
});

test('thumbnail generation can be stopped without replacing the current image', async () => {
  const original = globalThis.fetch; const controller = new AbortController();
  globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
    assert.ok(options?.signal);
    options!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  try {
    const promise = thumbnailApi.generate({ title: 'test' } as any, {} as any, {} as any, controller.signal);
    controller.abort();
    await assert.rejects(promise, { name: 'AbortError' });
  } finally { globalThis.fetch = original; }
});

test('thumbnail wording is requested inside AI artwork, not applied by a separate overlay', async () => {
  const { thumbnailPromptWithText, downloadStudioThumbnail } = await import('../src/lib/studio-thumbnail');
  const thumb={...newThumbnailDraft('HUMAN ORIGINS'),prompt:'Cinematic fossil scene without text, high contrast.',textOverlay:{primary:'HUMAN ORIGINS',secondary:'ANCIENT'}};
  const prompt=thumbnailPromptWithText(thumb);
  assert.match(prompt,/Write exactly "HUMAN ORIGINS" and "ANCIENT"/); assert.doesNotMatch(prompt,/without text/i); assert.match(prompt,/fossil scene/);
  let draw=0, clicked=0; const oldImage=globalThis.Image, oldDocument=globalThis.document;
  class FakeImage { onload:(()=>void)|null=null; onerror:(()=>void)|null=null; crossOrigin=''; naturalWidth=1280; naturalHeight=720; set src(_url:string){ queueMicrotask(()=>this.onload?.()); } }
  const ctx={drawImage:()=>{draw++;},fillText:()=>{throw new Error('overlay should not be drawn');}};
  Object.assign(globalThis,{Image:FakeImage,document:{createElement:(name:string)=>name==='canvas'?{width:0,height:0,getContext:()=>ctx,toDataURL:()=> 'data:image/png;base64,YQ=='}:{click:()=>{clicked++;}}}});
  try { await downloadStudioThumbnail({...thumb,imageUrl:'data:image/png;base64,YQ=='}); assert.equal(draw,1); assert.equal(clicked,1); }
  finally {globalThis.Image=oldImage;globalThis.document=oldDocument;}
});

test('2D concept uses supplied script and optional person without replacing existing image or flow media', async () => {
  const { thumbnailIdeaForWork, thumbnailConceptUpdate } = await import('../src/lib/studio-thumbnail');
  const work = newStudioWork('context-test', settings, ''); work.niche='vault_verse';
  work.idea = {title:'A chip story',summary:'A technology story'} as any;
  work.script = {structure:[{audio:'Jensen Huang describes the company.'}]} as any;
  work.thumbnail = {...newThumbnailDraft('OLD'),prompt:'old',imageUrl:'data:image/png;base64,YWJj'};
  work.media = [{id:'slot',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}];
  const input=thumbnailIdeaForWork(work,' Jensen Huang ');
  assert.match(input.thumbnailContext,/Jensen Huang/); assert.match(input.thumbnailStyle,/2D cartoon/); assert.equal(input.thumbnailSubject,'Jensen Huang');
  const revised = { ...newThumbnailDraft('NEW'), prompt:'new scene' };
  const updated={...work,...thumbnailConceptUpdate(work,revised,'Jensen Huang')};
  assert.equal(updated.thumbnail?.imageUrl,work.thumbnail.imageUrl); assert.equal(updated.thumbnail?.prompt,'new scene'); assert.deepEqual(updated.media,work.media);
  work.niche='history'; assert.equal(thumbnailIdeaForWork(work,'').thumbnailStyle,'standard');
});

test('saved or new concepts send the actual Coca-Cola topic and branded product to the image model', async () => {
  const { thumbnailPromptWithText, thumbnailConceptUpdate } = await import('../src/lib/studio-thumbnail');
  const work = newStudioWork('cola-test', settings, '');
  work.idea = { title: 'The Entire History of Coca-Cola' } as any;
  work.thumbnail = { ...newThumbnailDraft('SECRECY'), prompt: 'A secret vault and a generic bottle.', imageUrl: 'data:image/png;base64,b2xk' };
  work.thumbnailFlowStarted = true;
  work.media = [{id:'saved',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}];
  const prompt = thumbnailPromptWithText(work.thumbnail, { title: work.idea!.title });
  assert.match(prompt, /The Entire History of Coca-Cola/);
  assert.match(prompt, /recognizable Coca-Cola product the main focal point/);
  assert.match(prompt, /red-and-white Coca-Cola label/);
  assert.match(prompt.slice(0, 420), /red-and-white Coca-Cola label/);
  assert.match(prompt.slice(0, 420), /The Entire History of Coca-Cola/);
  assert.match(prompt, /if the scene conflicts with it, correct the scene/);
  assert.match(prompt, /brand may retain its label or logo/);
  assert.match(prompt, /Write exactly "SECRECY"/);
  const patch = thumbnailConceptUpdate(work, { ...newThumbnailDraft('NEW'), prompt: 'A Coca-Cola bottle' }, '');
  assert.equal(patch.thumbnail?.imageUrl, work.thumbnail.imageUrl);
  assert.equal(work.thumbnailFlowStarted, true);
  assert.equal(work.media[0]!.base64, 'c2F2ZWQ=');
});

test('topic guidance stays generic for unrelated titles and manual drafts', async () => {
  const { thumbnailPromptWithText } = await import('../src/lib/studio-thumbnail');
  const draft = { ...newThumbnailDraft(''), prompt: 'A desert landscape' };
  const prompt = thumbnailPromptWithText(draft, { title: 'The history of ancient Egypt', subject: 'a pyramid' });
  assert.match(prompt, /The history of ancient Egypt/);
  assert.match(prompt, /a pyramid/);
  assert.doesNotMatch(prompt, /Coca-Cola/i);
  assert.doesNotMatch(thumbnailPromptWithText(draft), /Video topic/);
});


test('cinematic horror sends story-specific style for new generation without touching old image or editor text', async () => {
  const { thumbnailStyleForWork, thumbnailPromptWithText, thumbnailIdeaForWork } = await import('../src/lib/studio-thumbnail');
  const work=newStudioWork('horror-thumbnail-test',settings,'');
  work.niche='horror_espanol';work.idea={title:'The Stranger at the Window'} as any;
  work.thumbnail={...newThumbnailDraft('OLD HEADLINE'),prompt:'A woman beside a dark window. Bright sticker cartoon and big letters.',imageUrl:'data:image/png;base64,b2xk'};
  work.media=[{id:'saved',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}];
  const snapshot=structuredClone(work);
  assert.equal(thumbnailStyleForWork(work),'cinematic-horror');
  assert.equal(thumbnailIdeaForWork(work,'').thumbnailStyle,'cinematic-horror');
  const prompt=thumbnailPromptWithText(work.thumbnail,{title:work.idea!.title,style:'cinematic-horror'});
  assert.match(prompt,/The Stranger at the Window/);assert.match(prompt,/hand-painted 2D animated horror/);assert.match(prompt,/midnight navy/);assert.match(prompt,/No text, letters/);
  assert.match(prompt,/override conflicting style/);assert.doesNotMatch(prompt,/Write exactly/);
  assert.deepEqual(work,snapshot);
  const withText=thumbnailPromptWithText(work.thumbnail,{style:'cinematic-horror',includeHorrorText:true});
  assert.match(withText,/Write exactly "OLD HEADLINE"/);
  work.thumbnailVisualStyle='standard'; assert.equal(thumbnailStyleForWork(work),'standard');
  assert.equal(thumbnailIdeaForWork(work,'').thumbnailStyle,'standard');
  work.niche='history'; delete work.thumbnailVisualStyle;assert.equal(thumbnailStyleForWork(work),'standard');
});

test('horror style preference persists independently from saved thumbnail and all other media', async () => {
  const work=newStudioWork('horror-pref-test',settings,'');
  work.thumbnail={...newThumbnailDraft('OLD'),prompt:'Original scene',imageUrl:'data:image/png;base64,b2xk'};
  work.thumbnailVersions=[{...work.thumbnail}];work.media=[{id:'s',base64:'c2F2ZWQ=',mimeType:'image/png',isVideo:false}];
  const before=structuredClone(work);await saveStudioWork(work);
  await saveStudioWork({...work,thumbnailVisualStyle:'cinematic-horror',thumbnailHorrorText:false});
  const after=await loadStudioWork(work.id);assert.ok(after);
  assert.equal(after.thumbnailVisualStyle,'cinematic-horror');assert.deepEqual(after.thumbnail,before.thumbnail);
  assert.deepEqual(after.thumbnailVersions,before.thumbnailVersions);assert.deepEqual(after.media,before.media);
});
