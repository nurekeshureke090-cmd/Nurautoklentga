import { findWikipediaSources, type WikipediaSnapshot } from './wikipedia-sources';
import type { ResearchResult, VideoIdea, VideoIdeasResponse } from '@/types';

/** These are retrieved references, not independently checked or necessarily complete evidence. */
export interface WikinewsSnapshot { query: string; fetchedAt: string; ideaTitle?: string; article: { pageId: number; title: string; url: string; extract: string } }
type Video = NonNullable<ResearchResult['videos']>[number];
export interface SourcedIdea { idea: VideoIdea; ideas: VideoIdeasResponse; video: Video; wikipedia: WikipediaSnapshot; wikinews: WikinewsSnapshot }

const STOP = new Set(['about','after','before','could','from','into','just','more','most','than','that','their','there','these','they','this','what','when','where','which','while','with','your','inside','story','stories','history','video','secret','secrets','revealed','explained','really','hidden','true','every','world','years','year','first','last','documentary','happened','would','could','mystery','explains','great']);
function terms(text: string): string[] {
  return [...new Set((text.normalize('NFKD').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(w => w.length >= 4 && !STOP.has(w)))];
}
/** A title overlap is a search filter only, not proof the articles refer to the same event. */
export function possiblyRelated(a: string, b: string): boolean {
  const words = new Set(terms(a));
  return terms(b).filter(w => words.has(w)).length >= 2;
}

/** Public lifetime views compared with each sampled channel's median; not search demand. */
export function rankReferenceVideos(research: ResearchResult): Video[] {
  const groups = new Map<string, Video[]>();
  for (const video of research.videos ?? []) {
    if (!video.channelId || !Number.isFinite(video.viewCount) || video.viewCount < 0) continue;
    const group = groups.get(video.channelId) ?? [];
    group.push(video); groups.set(video.channelId, group);
  }
  const ranked = [...groups.values()].map(group => {
    const sorted = group.map(v => v.viewCount).sort((a,b) => a-b);
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[middle]! : (sorted[middle-1]! + sorted[middle]!) / 2;
    return [...group].sort((a,b) => (b.viewCount / Math.max(1,median)) - (a.viewCount / Math.max(1,median)));
  });
  // Round-robin ensures a busy first channel does not crowd out other channels.
  const result: Video[] = [];
  for (let i=0; i<6; i++) for (const group of ranked) if (group[i]) result.push(group[i]!);
  return result;
}

/** Relative lifetime views within this sampled channel, not its private analytics. */
export function referenceVideoRelativeViews(research: ResearchResult, video: Video): number | null {
  const views = (research.videos ?? []).filter(v => v.channelId === video.channelId && Number.isFinite(v.viewCount) && v.viewCount >= 0).map(v => v.viewCount).sort((a,b) => a-b);
  if (views.length < 2 || !Number.isFinite(video.viewCount) || video.viewCount < 0) return null;
  const mid = Math.floor(views.length / 2);
  const median = views.length % 2 ? views[mid]! : (views[mid-1]! + views[mid]!) / 2;
  return median > 0 ? Math.round(video.viewCount / median * 10) / 10 : null;
}

export function sourceMatchesIdea(news: WikinewsSnapshot | undefined, idea: VideoIdea): boolean {
  return !!news && (news.ideaTitle ?? news.article.title) === idea.title;
}

async function newsRequest(params: Record<string,string>, fetcher: typeof fetch): Promise<any> {
  const url = new URL('https://en.wikinews.org/w/api.php');
  for (const [key,value] of Object.entries({format:'json',formatversion:'2',origin:'*', ...params})) url.searchParams.set(key,value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetcher(url.toString(), { credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal });
    if (!res.ok || !res.body || Number(res.headers.get('content-length')) > 1_500_000) throw new Error();
    const reader = res.body.getReader(); const decoder = new TextDecoder(); let str = '', size = 0;
    try { while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.byteLength; if (size > 1_500_000) { await reader.cancel(); throw new Error(); } str += decoder.decode(chunk.value,{stream:true}); } str += decoder.decode(); } finally { reader.releaseLock(); }
    const data: unknown = JSON.parse(str);
    if (!data || typeof data !== 'object' || 'error' in data) throw new Error();
    return data;
  } catch { throw new Error('Wikinews bilan bog‘lanib bo‘lmadi yoki javob yaroqsiz. Tadqiqot saqlandi.'); }
  finally { clearTimeout(timer); }
}

/** Parse only article paragraphs. The HTML is never inserted into the live document. */
export function newsParagraphs(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,iframe,table,.noprint,.mw-editsection,sup.reference').forEach(n => n.remove());
  const out: string[] = [];
  for (const node of doc.body.querySelectorAll('p, h2, h3')) {
    if (/^H[23]$/.test(node.tagName) && /^(sources|related news|external links|see also|references)\b/i.test((node.textContent || '').trim())) break;
    if (node.tagName !== 'P') continue;
    const text = (node.textContent || '').replace(/\s+/g,' ').trim();
    if (text.length >= 40) out.push(text);
  }
  return out.join('\n\n').slice(0,5500);
}

/** Find a specific Wikinews article from video subjects, then Wikipedia context.
 * YouTube titles are search hints, not evidence. No BBC content is used. */
export async function findSourcedCandidates(research: ResearchResult, fetcher: typeof fetch = fetch, limit = 3): Promise<SourcedIdea[]> {
  const candidatesFound: SourcedIdea[] = [];
  const seen = new Set<number>();
  limit = Math.max(1, Math.min(3, limit));
  const videos = rankReferenceVideos(research).filter(v => typeof v.title === 'string' && terms(v.title).length >= 2).slice(0,6);
  if (!videos.length) throw new Error('Mavzusi aniq videolar topilmadi. Tadqiqot saqlandi.');
  let lastConnectivityError: Error | undefined;
  for (const video of videos) {
    const query = terms(video.title).slice(0,2).join(' ').slice(0,200);
    let results: any;
    try { results = await newsRequest({ action:'query', list:'search', srsearch:query, srnamespace:'0', srlimit:'5' },fetcher); }
    catch (e) { lastConnectivityError = e instanceof Error ? e : undefined; continue; }
    const candidates = (Array.isArray(results?.query?.search) ? results.query.search : []).filter((x: any) => Number.isSafeInteger(x?.pageid) && x.pageid > 0 && typeof x.title === 'string' && x.title.length <= 200 && possiblyRelated(video.title,x.title)).slice(0,2);
    for (const hit of candidates) {
      if (seen.has(hit.pageid)) continue;
      seen.add(hit.pageid);
      try {
        const page = await newsRequest({ action:'parse', pageid:String(hit.pageid), prop:'text' },fetcher);
        if (page?.parse?.pageid !== hit.pageid || page?.parse?.title !== hit.title || typeof page?.parse?.text !== 'string') continue;
        const extract = newsParagraphs(page.parse.text);
        if (extract.length < 300) continue;
        let wikipedia: WikipediaSnapshot;
        try { wikipedia = await findWikipediaSources(hit.title,fetcher); }
        catch (e) {
          if (!(e instanceof Error) || !/maqola topilmadi/.test(e.message)) throw e;
          const compact = terms(hit.title).slice(0,3).join(' ');
          if (compact.length < 3) throw e;
          wikipedia = await findWikipediaSources(compact,fetcher);
        }
        const related = wikipedia.articles.filter(a => possiblyRelated(hit.title,a.title));
        if (!related.length) continue;
        const wiki: WikipediaSnapshot = {...wikipedia,articles:related};
        const wikinews: WikinewsSnapshot = { query, fetchedAt:new Date().toISOString(), article:{ pageId:hit.pageid, title:hit.title, url:`https://en.wikinews.org/?curid=${hit.pageid}`, extract } };
        // Preserve the exact reported subject; no model-generated allegation or embellished title.
        const idea: VideoIdea = { id:1,title:hit.title,hook:'',summary:'',whyItWillWork:'Related to a sampled video; interest is not guaranteed.',targetEmotion:'Curiosity',viralScore:0,estimatedCTR:'Unknown',estimatedRetention:'Unknown',competition:'Medium',difficulty:'Medium',estimatedDuration:'To be determined from available evidence',thumbnailConcept:'A factual visual related to the article',thumbnailText:'',searchKeywords:terms(hit.title).slice(0,5),targetAudience:'Documentary viewers',seriesPotential:0,contentGapUsed:'',risks:['Sources may be incomplete or inaccurate; verify independently.'],nextPossibleVideos:[],inspiredByVideos:[(research.videos ?? []).indexOf(video)+1] };
        candidatesFound.push({idea,ideas:{ideas:[idea],topIdeas:[]},video,wikipedia:wiki,wikinews});
        if (candidatesFound.length >= limit) return candidatesFound;
      } catch (e) { lastConnectivityError = e instanceof Error ? e : undefined; }
    }
  }
  if (candidatesFound.length) return candidatesFound;
  if (lastConnectivityError && /bog‘lanib bo‘lmadi/.test(lastConnectivityError.message)) throw lastConnectivityError;
  throw new Error('Wikinews va Wikipedia’da shu video mavzulariga yetarlicha mos maqola topilmadi. Taxminiy g‘oya yaratilmagan; boshqa mavzu bilan qayta urinib ko‘ring.');
}

/** Backward-compatible single-article lookup for callers that explicitly need one. */
export async function findSourcedIdea(research: ResearchResult, fetcher: typeof fetch = fetch): Promise<SourcedIdea> {
  return (await findSourcedCandidates(research,fetcher,1))[0]!;
}
