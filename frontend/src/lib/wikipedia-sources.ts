/** A bounded snapshot of actual Wikipedia extracts, not proof that a claim is true. */
export interface WikipediaArticle { pageId: number; title: string; url: string; extract: string }
export interface WikipediaSnapshot { query: string; fetchedAt: string; articles: WikipediaArticle[] }

const API = 'https://en.wikipedia.org/w/api.php';
async function wikiRequest(params: Record<string, string>, fetcher: typeof fetch): Promise<any> {
  const url = new URL(API);
  for (const [name, value] of Object.entries({ format: 'json', formatversion: '2', origin: '*', ...params })) url.searchParams.set(name, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetcher(url.toString(), { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Wikipedia javob bermadi.');
    // Bound the response even when the server does not send Content-Length.
    if (Number(response.headers.get('content-length')) > 1_500_000) throw new Error('Wikipedia javobi juda katta.');
    if (!response.body) throw new Error('Wikipedia javobi bo‘sh.');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let json = '', size = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 1_500_000) { await reader.cancel(); throw new Error('Wikipedia javobi juda katta.'); }
        json += decoder.decode(chunk.value, { stream: true });
      }
      json += decoder.decode();
    } finally { reader.releaseLock(); }
    const data: unknown = JSON.parse(json);
    if (!data || typeof data !== 'object' || 'error' in data) throw new Error('Wikipedia javobi yaroqsiz.');
    return data;
  } catch { throw new Error('Wikipedia bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.'); }
  finally { clearTimeout(timer); }
}

/** Retain the beginning plus a later passage with overlapping topic terms. */
export function relevantExcerpt(raw: string, query: string): string {
  const text = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  if (text.length <= 5500) return text;
  const stop = new Set(['the', 'and', 'with', 'from', 'that', 'this', 'what', 'when', 'where', 'inside', 'story', 'history', 'about', 'will', 'video', 'company', 'case']);
  const terms = [...new Set((query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length >= 4 && !stop.has(w)))].slice(0, 12);
  let bestStart = 2200, bestScore = 0;
  for (let start = 2200; start < text.length; start += 1500) {
    const passage = text.slice(start, start + 3100).toLowerCase();
    const score = terms.reduce((sum, word) => sum + (passage.includes(word) ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; bestStart = start; }
  }
  return `${text.slice(0, 2200)}\n\n[Excerpt from later in the article]\n${text.slice(bestStart, bestStart + 3100)}`.slice(0, 5500);
}

/** Only the selected title is sent to Wikipedia. No arbitrary URLs are fetched. */
export async function findWikipediaSources(title: string, fetcher: typeof fetch = fetch): Promise<WikipediaSnapshot> {
  const query = title.trim().slice(0, 200);
  if (query.length < 3) throw new Error('Wikipedia qidiruvi uchun mavzu juda qisqa.');
  const search = await wikiRequest({ action: 'query', list: 'search', srsearch: query, srnamespace: '0', srlimit: '3' }, fetcher);
  const ids = [...new Set((Array.isArray(search?.query?.search) ? search.query.search : [])
    .map((item: {pageid?: unknown}) => item.pageid)
    .filter((id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0))].slice(0, 3);
  if (!ids.length) throw new Error('Wikipedia’da bu mavzuga maqola topilmadi. Ssenariy to‘qib yozilmadi.');
  const responses = await Promise.all(ids.map(id => wikiRequest({ action: 'query', prop: 'extracts|pageprops', pageids: String(id), explaintext: '1' }, fetcher)));
  const articles: WikipediaArticle[] = [];
  for (let i = 0; i < ids.length; i++) {
    const page = responses[i]?.query?.pages?.[0];
    if (!page || page.missing || page.pageprops?.disambiguation !== undefined || page.pageid !== ids[i] || typeof page.title !== 'string' || typeof page.extract !== 'string') continue;
    const extract = relevantExcerpt(page.extract, query);
    if (extract.length < 100) continue;
    articles.push({ pageId: ids[i] as number, title: page.title.slice(0, 200), url: `https://en.wikipedia.org/?curid=${ids[i]}`, extract });
  }
  if (!articles.length) throw new Error('Wikipedia’da foydalanish mumkin bo‘lgan maqola topilmadi. Ssenariy to‘qib yozilmadi.');
  return { query, fetchedAt: new Date().toISOString(), articles };
}
