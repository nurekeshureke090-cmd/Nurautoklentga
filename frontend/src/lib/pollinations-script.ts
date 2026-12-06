import type { AIAnalysis, ResearchResult, VideoIdea } from '@/types';

/** Best-effort short script fallback. No site/Google tokens are sent. */
export async function generateBrowserScript(idea: VideoIdea, research: ResearchResult, analysis: AIAnalysis, durationMinutes?: number, language?: string): Promise<string> {
  const title = typeof idea.title === 'string' ? idea.title.slice(0, 200) : '';
  if (!title) throw new Error('Avval video g‘oyasini tanlang.');
  const titles = (research.videos ?? []).slice(0, 5).map(v => String(v.title).slice(0, 120)).join('; ');
  const hook = typeof idea.hook === 'string' ? idea.hook.slice(0, 300) : '';
  const summary = typeof idea.summary === 'string' ? idea.summary.slice(0, 300) : '';
  const direction = typeof analysis.recommendedDirection === 'string' ? analysis.recommendedDirection.slice(0, 300) : '';
  const scope = research.source === 'channel' ? 'These are the user’s own videos, not competitors or market research.' : 'Do not invent research evidence.';
  const prompt = `Write a complete original YouTube voiceover script in ${language ? `the language ${language}` : "the same language as the title"}. ${scope}\nTitle: ${title}\nHook: ${hook}\nSummary: ${summary}\nResearch video titles: ${titles}\nDirection: ${direction}\nFor factual or historical topics, do not invent facts; acknowledge uncertainty. Start with a compelling specific hook, a clear promise and appropriate stakes. Deliver the promise; use natural changes of perspective without inventing facts. Build a clear beginning, middle and ending with concrete details supported by evidence, natural transitions and no filler. Do not copy video titles or invent quotations or events. ${durationMinutes ? `Aim for approximately ${Math.round(durationMinutes * 145)} words for ${durationMinutes} minutes if possible.` : "180-250 words total."} Return only the exact spoken narration as plain text in 3 or 4 paragraphs. No JSON, headings, quotation marks, directions, sound effects, or explanations.`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  let response: Response;
  try {
    response = await fetch('https://text.pollinations.ai/', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
      body: JSON.stringify({ model: 'openai-fast', messages: [{ role: 'user', content: prompt }], max_tokens: durationMinutes ? Math.min(6000, Math.max(900, Math.ceil(durationMinutes * 300 + 200))) : 900 }),
    });
  } catch {
    throw new Error('Pollinations bilan bog‘lanib bo‘lmadi. Internetni tekshirib, keyinroq qayta urinib ko‘ring.');
  } finally { clearTimeout(timer); }
  if (response.status === 402 || response.status === 429) {
    const retry = Number(response.headers.get('Retry-After'));
    throw new Error(`Pollinations bepul limiti band. ${Number.isFinite(retry) && retry > 0 ? `${Math.ceil(retry)} soniyadan` : 'Birozdan'} so‘ng qayta urinib ko‘ring.`);
  }
  if (!response.ok) throw new Error('Pollinations matn xizmati hozir ishlamayapti. Keyinroq qayta urinib ko‘ring.');
  const text = (await response.text()).trim();
  if (text.split(/\s+/).filter(Boolean).length < 30 || /^[{[]/.test(text) || /^(?:i(?:'|’)m sorry|i cannot|i can(?:'|’)t|as an ai)/i.test(text)) {
    throw new Error('Pollinations foydalanib bo‘ladigan matn qaytarmadi. Keyinroq qayta urinib ko‘ring.');
  }
  return text;
}
