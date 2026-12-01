import type { AIAnalysis, ResearchResult, VideoIdea } from '@/types';

/** Best-effort short script fallback. No site/Google tokens are sent. */
export async function generateBrowserScript(idea: VideoIdea, research: ResearchResult, analysis: AIAnalysis): Promise<unknown> {
  const title = typeof idea.title === 'string' ? idea.title.slice(0, 200) : '';
  if (!title) throw new Error('Avval video g‘oyasini tanlang.');
  const titles = (research.videos ?? []).slice(0, 5).map(v => String(v.title).slice(0, 120)).join('; ');
  const hook = typeof idea.hook === 'string' ? idea.hook.slice(0, 300) : '';
  const summary = typeof idea.summary === 'string' ? idea.summary.slice(0, 300) : '';
  const direction = typeof analysis.recommendedDirection === 'string' ? analysis.recommendedDirection.slice(0, 300) : '';
  const scope = research.source === 'channel' ? 'These are the user’s own videos, not competitors or market research.' : 'Do not invent research evidence.';
  const prompt = `Write a short complete YouTube voiceover script in the same language as the title. ${scope}\nTitle: ${title}\nHook: ${hook}\nSummary: ${summary}\nResearch video titles: ${titles}\nDirection: ${direction}\nFor factual or historical topics, do not invent facts; acknowledge uncertainty. Write 4 parts: intro, story_1, story_2, conclusion. Each audio field is 70-100 words of spoken narration, NOT sound effects. Each visual and content field is one short sentence. Return complete JSON under 1400 tokens: {"script":{"title":"...","hook":"...","structure":[{"type":"intro","content":"...","visual":"...","audio":"...","tone":"..."}]}}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  let response: Response;
  try {
    response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
      body: JSON.stringify({ model: 'openai-fast', messages: [{ role: 'user', content: prompt }], max_tokens: 1400 }),
    });
  } catch {
    throw new Error('Pollinations bilan bog‘lanib bo‘lmadi. Internetni tekshirib, keyinroq qayta urinib ko‘ring.');
  } finally { clearTimeout(timer); }
  if (response.status === 402 || response.status === 429) {
    const retry = Number(response.headers.get('Retry-After'));
    throw new Error(`Pollinations bepul limiti band. ${Number.isFinite(retry) && retry > 0 ? `${Math.ceil(retry)} soniyadan` : 'Birozdan'} so‘ng qayta urinib ko‘ring.`);
  }
  if (!response.ok) throw new Error('Pollinations matn xizmati hozir ishlamayapti. Keyinroq qayta urinib ko‘ring.');
  try {
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const text = payload.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error();
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned.slice(cleaned.indexOf('{'), cleaned.lastIndexOf('}') + 1)) as { script?: unknown };
    if (!parsed.script || typeof parsed.script !== 'object') throw new Error();
    return parsed.script;
  } catch {
    throw new Error('Pollinations to‘liq ssenariy qaytarmadi. Keyinroq qayta urinib ko‘ring.');
  }
}
