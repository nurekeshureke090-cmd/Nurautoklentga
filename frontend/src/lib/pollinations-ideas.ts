import { researchNicheLabel } from './research-niche';
import type { AIAnalysis, ResearchResult } from '@/types';

/** Keyless, best-effort fallback, called only when the server's Pollinations request fails.
 * Only research titles and a short analysis are shared; no site or Google tokens. */
export async function generateBrowserIdeas(research: ResearchResult, analysis: AIAnalysis): Promise<unknown[]> {
  const titles = (research.videos ?? []).slice(0, 10)
    .map((video, index) => `${index + 1}. ${String(video.title).slice(0, 150)} (${video.viewCount} lifetime views, published ${video.publishedAt})`)
    .join('\n');
  if (!titles) throw new Error('Tadqiqotda video topilmadi. Tadqiqotni qayta bajaring.');
  const direction = typeof analysis.recommendedDirection === 'string' ? analysis.recommendedDirection.slice(0, 500) : '';
  const patterns = Array.isArray(analysis.successfulPatterns) ? analysis.successfulPatterns.filter(x => typeof x === 'string').join(', ').slice(0, 500) : '';
  const scope = research.source === 'channel'
    ? 'This is the user’s channel only. Do not claim competitor data or market trends.'
    : research.sampling ? 'This is a biased search sample of public videos from up to 10 channels published in a selected period. Views are lifetime counts, not views earned in that period. Do not generalize to all YouTube or invent private analytics.' : 'Use only the supplied video data; do not invent evidence.';
  const prompt = `Create 3 original, practical YouTube video ideas inspired by these video titles. ${scope} Reference actual source video numbers in inspiredByVideos and use the specific topic of the cited video. Never invent trends or search demand. Match the language of the titles. Narrow each idea via Direction -> Niche -> Subniche -> Format (repeatable format, never generic broad topics). Take the MECHANIC (structure, tension, title template), not a copy. Label topicLifecycle as "Hype" (2-4 mo peak) or "Evergreen" and monetizationRisk as "Low" | "Medium" | "High". Give each idea a distinct viewer promise, hook and thumbnail concept. Titles: 40-60 characters, concrete subject (person, place, event) in the first words, one honest curiosity gap or stake, no emoji or hashtags. thumbnailText: 2-4 big words that add to the title, never repeat it. thumbnailConcept: one bright full-colour focal subject, never grey or dark. Do not invent search volume, CTR or retention statistics.\nNiche: ${researchNicheLabel(research.niche).slice(0, 200)}\nVideos:\n${titles}\nPatterns: ${patterns}\nDirection: ${direction}\nReturn ONLY complete JSON: {"ideas":[{"title":"short title","hook":"opening hook","summary":"one short sentence","whyItWillWork":"reason based on supplied titles","direction":"broad","niche":"narrower","subniche":"repeatable format","formatType":"format","topicLifecycle":"Evergreen","monetizationRisk":"Low","riskNote":"","crossNicheTwists":["twist 1"],"rpmEstimateNote":"short note","thumbnailConcept":"visual idea","thumbnailText":"short text","searchKeywords":["keyword"],"inspiredByVideos":[1]}]}. Keep each field short.`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35_000);
  let response: Response;
  try {
    response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      body: JSON.stringify({ model: 'openai-fast', response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }], max_tokens: 1200 }),
    });
  } catch {
    throw new Error('Pollinations bilan bog‘lanib bo‘lmadi. Internetni tekshirib, birozdan so‘ng qayta urinib ko‘ring.');
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 402 || response.status === 429) {
    const retry = Number(response.headers.get('Retry-After'));
    const wait = Number.isFinite(retry) && retry > 0 ? `${Math.ceil(retry)} soniyadan` : 'birozdan';
    throw new Error(`Pollinations bepul limiti band. ${wait} so‘ng qayta urinib ko‘ring.`);
  }
  if (!response.ok) throw new Error('Pollinations matn xizmati hozir ishlamayapti. Birozdan so‘ng qayta urinib ko‘ring.');
  try {
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const text = payload.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error();
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as { ideas?: unknown };
    if (!Array.isArray(parsed.ideas) || !parsed.ideas.length) throw new Error();
    return parsed.ideas.slice(0, 10);
  } catch {
    throw new Error('Pollinations to‘liq g‘oyalar qaytarmadi. Birozdan so‘ng qayta urinib ko‘ring.');
  }
}
