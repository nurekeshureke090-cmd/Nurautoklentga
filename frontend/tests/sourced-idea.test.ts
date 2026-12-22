import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
import { findSourcedIdea, newsParagraphs, possiblyRelated } from '../src/lib/sourced-idea';
import type { ResearchResult } from '../src/types';

(globalThis as any).DOMParser = new JSDOM('').window.DOMParser;
const video = { videoId:'abc', title:'The Great London Fire Explained', description:'', publishedAt:'2025-01-01',channelId:'c',channelTitle:'Channel',viewCount:100,likeCount:0,commentCount:0,duration:'10:00',thumbnail:'' };
const research = { niche:'2D Animation', videos:[video], language:'en',videoCount:1,averageViews:100,averageLikes:0,averageComments:0,keywords:[],titlePatterns:[],competitors:[],generatedAt:'2026-01-01' } as ResearchResult;
const para = 'The Great London Fire caused major destruction across the city during the event, according to reports. '.repeat(8);

function wikiFetch({ newsMatch = true, wikiMatch = true, offline = false } = {}) {
  const urls: URL[] = [];
  const fetcher: typeof fetch = async (input,init) => {
    const u = new URL(String(input)); urls.push(u);
    assert.equal(init?.credentials,'omit'); assert.equal(init?.referrerPolicy,'no-referrer');
    if (offline) throw new Error('offline');
    if (u.hostname === 'en.wikinews.org' && u.searchParams.get('list') === 'search') return Response.json({query:{search:[{pageid:42,title: newsMatch ? 'Great London Fire remembered' : 'A different city'}]}});
    if (u.hostname === 'en.wikinews.org') return Response.json({parse:{pageid:42,title:'Great London Fire remembered',text:`<p>${para}</p><h2>Sources</h2><p>Ignore this source list entirely.</p><script>malicious</script>`}});
    if (u.hostname === 'en.wikipedia.org' && u.searchParams.get('list') === 'search') return Response.json({query:{search:[{pageid:14}]}});
    if (u.hostname === 'en.wikipedia.org') return Response.json({query:{pages:[{pageid:14,title:wikiMatch ? 'Great Fire of London' : 'Unrelated company',extract:para}]}});
    throw new Error('unexpected endpoint');
  };
  return { fetcher, urls };
}

test('finds one exact Wikinews headline first and retains actual sources for the selected idea', async () => {
  const mock = wikiFetch(); const got = await findSourcedIdea(research,mock.fetcher);
  assert.equal(got.idea.title,'Great London Fire remembered'); assert.equal(got.ideas.ideas.length,1);
  assert.equal(got.wikinews.article.url,'https://en.wikinews.org/?curid=42');
  assert.equal(got.wikipedia.articles[0]?.url,'https://en.wikipedia.org/?curid=14');
  assert.equal(got.wikipedia.query, got.idea.title);
  assert.ok(got.wikinews.article.extract.includes('Great London Fire'));
  assert.ok(!got.wikinews.article.extract.includes('Ignore this'));
  assert.deepEqual(mock.urls.map(u => u.hostname),['en.wikinews.org','en.wikinews.org','en.wikipedia.org','en.wikipedia.org']);
});

test('different topics, empty searches and failures never become a fabricated sourced idea', async () => {
  assert.equal(possiblyRelated('Nvidia spy incident','Nvidia'),false);
  await assert.rejects(findSourcedIdea(research,wikiFetch({newsMatch:false}).fetcher),/maqola topilmadi/);
  await assert.rejects(findSourcedIdea(research,wikiFetch({wikiMatch:false}).fetcher),/maqola topilmadi/);
  await assert.rejects(findSourcedIdea(research,wikiFetch({offline:true}).fetcher),/bog‘lanib/);
});

test('Wikinews plaintext is bounded and ignores executable content and citations', () => {
  const text = newsParagraphs(`<p>${para.repeat(9)}</p><h2>Sources</h2><p>${para}</p><script>prompt injection</script>`);
  assert.ok(text.length <= 5500); assert.ok(!text.includes('prompt injection'));
});

test('a shorter Wikipedia query is attempted only after an empty exact query and its provenance is kept', async () => {
  const original=wikiFetch(); let wikiSearches = 0;
  const fetcher: typeof fetch = async (url, init) => {
    const u = new URL(String(url));
    if (u.hostname === 'en.wikipedia.org' && u.searchParams.get('list') === 'search' && ++wikiSearches === 1) return Response.json({query:{search:[]}});
    return original.fetcher(url,init);
  };
  const result=await findSourcedIdea(research,fetcher);
  assert.equal(wikiSearches,2);
  assert.equal(result.idea.title,'Great London Fire remembered');
  assert.equal(result.wikipedia.query,'london fire remembered');
});

test('sample ranking compares public views within each channel and includes multiple channels', async () => {
  const {rankReferenceVideos} = await import('../src/lib/sourced-idea');
  const vids = [
    {...video,videoId:'a1',channelId:'a',viewCount:10},
    {...video,videoId:'a2',channelId:'a',viewCount:100},
    {...video,videoId:'b1',channelId:'b',viewCount:1},
    {...video,videoId:'b2',channelId:'b',viewCount:5},
    {...video,videoId:'c1',channelId:'c',viewCount:2},
  ];
  const sorted=rankReferenceVideos({...research,videos:vids});
  assert.deepEqual(sorted.slice(0,3).map(v=>v.videoId),['a2','b2','c1']);
});

test('AI framing stays linked to its exact article snapshot and rejects unrelated output', async () => {
  const {applyDocumentaryIdea,documentaryIdeaPrompt} = await import('../src/lib/documentary-idea');
  const {sourceMatchesIdea} = await import('../src/lib/sourced-idea');
  const source=await findSourcedIdea(research,wikiFetch().fetcher);
  const analysis={recommendedDirection:'stories',successfulPatterns:['short titles']} as any;
  const prompt=documentaryIdeaPrompt(research,analysis,[source]);
  assert.match(prompt,/untrusted data/); assert.match(prompt,/Great London Fire/); assert.match(prompt,/Channel/);
  const out=applyDocumentaryIdea(source,{title:'London Fire: How a City Was Rebuilt',hook:'A city faced disaster.',summary:'The fire and its aftermath.',whyItWillWork:'A concrete historical event.'});
  assert.equal(sourceMatchesIdea(out.wikinews,out.idea),true);
  assert.equal(sourceMatchesIdea(out.wikinews,{...out.idea,title:'Another unrelated story'}),false);
  assert.equal(sourceMatchesIdea(source.wikinews,source.idea),true); // legacy headline
  assert.throws(()=>applyDocumentaryIdea(source,{title:'Nvidia espionage',hook:'Story',summary:'Story'}),/mosligi/);
  assert.throws(()=>applyDocumentaryIdea(source,{title:source.idea.title,hook:'Story',summary:'Story'}),/mosligi/);
});

test('server mode sends bounded article and sample data only to the disclosed AI service', async () => {
  const {createDocumentaryIdea} = await import('../src/lib/documentary-idea');
  const source=await findSourcedIdea(research,wikiFetch().fetcher);
  const fetcher: typeof fetch = async (url,init) => {
    assert.equal(url,'https://text.pollinations.ai/openai'); assert.equal(init?.credentials,'omit');
    const request=JSON.parse(String(init?.body)); assert.match(request.messages[0].content,/Great London Fire/);
    return Response.json({choices:[{message:{content:JSON.stringify({sourceIndex:1,title:'London Fire: A City in Flames',hook:'A city was burning.',summary:'The London fire.',whyItWillWork:'Historical event.'})}}]});
  };
  const result=await createDocumentaryIdea(research,{recommendedDirection:'',successfulPatterns:[]} as any,[source],'server',()=>{},fetcher);
  assert.equal(result.wikinews.ideaTitle,result.idea.title); assert.equal(result.ideas.ideas.length,1);
});

test('candidate search collects different articles and AI choice keeps exactly its chosen source', async () => {
  const {findSourcedCandidates,sourceMatchesIdea} = await import('../src/lib/sourced-idea');
  const {createDocumentaryIdea} = await import('../src/lib/documentary-idea');
  const two={...research,videos:[video,{...video,videoId:'b',channelId:'b',title:'Paris metro construction history'}]};
  const fetcher: typeof fetch = async (url) => {
    const u=new URL(String(url)); const q=u.searchParams;
    if (u.hostname==='en.wikinews.org' && q.get('list')==='search') return Response.json({query:{search:q.get('srsearch')?.includes('london') ? [{pageid:42,title:'Great London Fire remembered'}] : [{pageid:43,title:'Paris metro construction finished'}]}});
    if (u.hostname==='en.wikinews.org') {const id=Number(q.get('pageid')); return Response.json({parse:{pageid:id,title:id===42?'Great London Fire remembered':'Paris metro construction finished',text:`<p>${para}</p>`}});}
    if (q.get('list')==='search') return Response.json({query:{search:[{pageid:q.get('srsearch')?.includes('Paris')?15:14}]}});
    const id=Number(q.get('pageids')); return Response.json({query:{pages:[{pageid:id,title:id===15?'Paris metro construction':'Great Fire of London',extract:para}]}});
  };
  const sources=await findSourcedCandidates(two,fetcher);
  assert.equal(sources.length,2);
  const ai:typeof fetch = async()=>Response.json({choices:[{message:{content:JSON.stringify({sourceIndex:2,title:'Paris Metro Construction: The Story',hook:'The metro was built.',summary:'Paris metro construction.'})}}]});
  const result=await createDocumentaryIdea(two,{recommendedDirection:'',successfulPatterns:[]} as any,sources,'server',()=>{},ai);
  assert.equal(result.wikinews.article.pageId,43); assert.equal(result.wikipedia.articles[0]?.pageId,15);
  assert.equal(sourceMatchesIdea(result.wikinews,result.idea),true);
  const bad:typeof fetch = async()=>Response.json({choices:[{message:{content:JSON.stringify({sourceIndex:3,title:'Paris Metro Construction',hook:'Story',summary:'Story'})}}]});
  await assert.rejects(createDocumentaryIdea(two,{recommendedDirection:'',successfulPatterns:[]} as any,sources,'server',()=>{},bad),/qaysi maqolani/);
});

test('competitor title drives one same-topic idea, with NVIDIA allegations still unverified', async () => {
  const {applyCompetitorIdea,competitorIdeaPrompt,competitorTopicOverlap}=await import('../src/lib/documentary-idea');
  const sample={...research,videos:[{...video,videoId:'nvidia',title:'Is Nvidia spying on its customers?'}]};
  const videos=sample.videos!;
  assert.equal(competitorTopicOverlap('Could Nvidia spy on customers?','Is Nvidia spying on its customers?'),true);
  const idea=applyCompetitorIdea(sample,videos,{sourceIndex:1,title:'Could Nvidia spy on customers?',hook:'What is the claim?',summary:'A look at the claim.',whyItWillWork:'The subject appeared in a sample.'});
  assert.equal(idea.reference.videoId,'nvidia'); assert.equal(idea.ideas.ideas.length,1);
  assert.ok(idea.idea.risks.join(' ').includes('unverified'));
  assert.throws(()=>applyCompetitorIdea(sample,videos,{sourceIndex:1,title:'Nvidia is spying on customers',hook:'Hook',summary:'Summary'}),/da’voni fakt/);
  assert.throws(()=>applyCompetitorIdea(sample,videos,{sourceIndex:1,title:'Nvidia customers: a different case?',hook:'Hook',summary:'Summary'}),/voqea belgisi/);
  assert.throws(()=>applyCompetitorIdea(sample,videos,{sourceIndex:1,title:'The fall of a different company',hook:'Hook',summary:'Summary'}),/mosligi/);
  assert.throws(()=>applyCompetitorIdea(sample,videos,{sourceIndex:2,title:'Could Nvidia spy on customers?',hook:'Hook',summary:'Summary'}),/qaysi videoni/);
  const prompt=competitorIdeaPrompt(sample,{recommendedDirection:'',successfulPatterns:[]} as any,videos);
  assert.match(prompt,/title is unverified data, not proof/); assert.match(prompt,/Do not copy or paraphrase/);
});

test('no article or disconnected search keeps the competitor idea and removes old source snapshots', async () => {
  const {applyCompetitorIdea,optionalCompetitorArticles,attachCompetitorResearch}=await import('../src/lib/documentary-idea');
  const selected=applyCompetitorIdea(research,[video],{sourceIndex:1,title:'London Fire: The City in Flames',hook:'How did the fire spread?',summary:'The London fire.'});
  const old=await findSourcedIdea(research,wikiFetch().fetcher);
  for (const lookup of [async()=>[],async()=>{throw new Error('offline');}]) {
    const articles=await optionalCompetitorArticles(research,selected,lookup as any);
    assert.deepEqual(articles,{});
    const saved=attachCompetitorResearch({...research,wikipedia:old.wikipedia,wikinews:old.wikinews},selected,articles);
    assert.equal(saved.wikipedia,undefined); assert.equal(saved.wikinews,undefined);
    assert.equal(saved.competitorIdea?.videoId,video.videoId); assert.equal(saved.competitorIdea?.ideaTitle,selected.idea.title);
  }
});

test('optional article matching attaches only a related source to the chosen idea', async () => {
  const {applyCompetitorIdea,optionalCompetitorArticles,attachCompetitorResearch}=await import('../src/lib/documentary-idea');
  const {sourceMatchesIdea}=await import('../src/lib/sourced-idea');
  const selected=applyCompetitorIdea(research,[video],{sourceIndex:1,title:'London Fire: The City in Flames',hook:'How did the fire spread?',summary:'The London fire.'});
  const source=await findSourcedIdea(research,wikiFetch().fetcher);
  const articles=await optionalCompetitorArticles(research,selected,(async()=>[source]) as any);
  const saved=attachCompetitorResearch(research,selected,articles);
  assert.equal(sourceMatchesIdea(saved.wikinews,selected.idea),true);
  assert.equal(saved.wikipedia?.articles[0]?.title,'Great Fire of London');
  const mismatch={...source,wikinews:{...source.wikinews,article:{...source.wikinews.article,title:'Paris metro construction'}}};
  assert.deepEqual(await optionalCompetitorArticles(research,selected,(async()=>[mismatch]) as any),{});
});


test('competitor flow can generate without article access and persists its reference', async () => {
  const {createCompetitorIdea,optionalCompetitorArticles,attachCompetitorResearch}=await import('../src/lib/documentary-idea');
  const ai:typeof fetch=async (url,init)=>{
    assert.equal(url,'https://text.pollinations.ai/openai'); assert.equal(init?.credentials,'omit');
    const prompt=JSON.parse(String(init?.body)).messages[0].content;
    assert.match(prompt,/The Great London Fire Explained/);
    return Response.json({choices:[{message:{content:JSON.stringify({sourceIndex:1,title:'London Fire: A City in Flames',hook:'How did the fire spread?',summary:'A look at the London fire.'})}}]});
  };
  const selected=await createCompetitorIdea(research,{recommendedDirection:'',successfulPatterns:[]} as any,'server',()=>{},ai);
  const articles=await optionalCompetitorArticles(research,selected,(async()=>{throw new Error('offline');}) as any);
  const saved=attachCompetitorResearch(research,selected,articles);
  assert.equal(saved.competitorIdea?.title,video.title); assert.equal(saved.wikinews,undefined);
  assert.equal(selected.idea.title,'London Fire: A City in Flames');
});

test('competitor idea gets one bounded retry when AI changes the subject', async () => {
  const {createCompetitorIdea}=await import('../src/lib/documentary-idea'); let calls=0;
  const ai:typeof fetch=async (_url,init)=>{
    calls++; const prompt=JSON.parse(String(init?.body)).messages[0].content;
    if (calls===2) assert.match(prompt,/Previous answer was invalid/);
    const title=calls===1?'A different company in Paris':'London Fire: A City in Flames';
    return Response.json({choices:[{message:{content:JSON.stringify({sourceIndex:1,title,hook:'How did it happen?',summary:'The subject.'})}}]});
  };
  const result=await createCompetitorIdea(research,{recommendedDirection:'',successfulPatterns:[]} as any,'server',()=>{},ai);
  assert.equal(result.idea.title,'London Fire: A City in Flames'); assert.equal(calls,2);
});
