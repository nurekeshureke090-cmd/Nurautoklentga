/**
 * Studio pipeline end-to-end (offline): AI tahlil → g‘oya → ssenariy → ovoz →
 * kadr promptlari → Flow rasmlari → miniatyura → montaj vaqt jadvali.
 *
 * Haqiqiy backend (Express) ishga tushadi; tashqi xizmatlar o‘rniga soxta
 * javob beriladi: bepul matn AI (Pollinations), TTS va Flow. Bu sinov
 * bosqichlar bir-biriga to‘g‘ri ulanishini tekshiradi, AI sifatini emas.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { scriptWithMeasuredAudio } from '../src/lib/unified-studio';
import { buildFlowResults } from '../src/lib/flow-media-results';
import { buildSynchronizedTimeline, scriptSignature } from '../src/lib/synchronized-timeline';
import { cleanSceneDescription, type FlowItem, type FlowMedia } from '../src/lib/flow-extension';
import { thumbnailPromptWithText, thumbnailWithImage } from '../src/lib/studio-thumbnail';
import type { Script, VoiceoverResponse } from '../src/types';
import 'fake-indexeddb/auto';

const TITLE = 'How Maggi Noodles Conquered the World';
const NARRATION = [
  'In 1884 a Swiss miller named Julius Maggi watched factory workers go hungry. He wanted cheap, quick food that still felt nourishing. His first products were bean flours and bottled seasoning.',
  'A century later the brand reached India. In 1983 the two minute noodle packet arrived, and families were sceptical. Mothers worried about instant food, so the company sold it as a snack for children after school.',
  'By the nineties the yellow packet was everywhere. Hostels, railway stations and kitchens shared the same smell of masala. Then in 2015 a food safety scare pulled every packet off the shelves.',
  'Five months later Maggi came back. Fans queued at shops, and the brand regained most of its market. Today the story shows how habit, nostalgia and trust can rebuild a product almost overnight.',
].join('\n\n');

function aiReply(system: string, user: string): string {
  const s = `${system}\n${user}`.toLowerCase();
  const head = system.slice(0, 120).toLowerCase();
  if (s.includes('return only spoken narration')) return NARRATION;
  if (head.includes('thumbnail')) return JSON.stringify({ thumbnail: { concept: 'A Maggi packet beside a rising timeline of its global journey', prompt: 'Yellow noodle packet in front of a glowing world map with timeline icons', visualElements: { background: 'world map', foreground: 'packet', focus: 'packet', hiddenDetails: [] }, colors: { primary: '#141827', secondary: '#0d0d1a', accent: '#ffd000', highlight: '#ffffff' }, textOverlay: { primary: 'HOW IT BEGAN', secondary: '' } } });
  if (head.includes('content strategist') && !head.includes('senior')) return IDEAS();
  if (s.includes('beats')) {
    const parsed = JSON.parse(user.slice(user.indexOf('{'))) as { scenes?: Array<{ scene: number; beats: string[] }> };
    return JSON.stringify(Object.fromEntries((parsed.scenes ?? []).map(sc => [String(sc.scene), sc.beats.map((b, i) => `Scene ${sc.scene} shot ${i + 1}: ${b.slice(0, 60)}`)])));
  }
  return JSON.stringify({ analysis: ANALYSIS });
}
const IDEAS = () => JSON.stringify({ ideas: [1, 2, 3].map(i => ({ title: i === 1 ? TITLE : `${TITLE} part ${i}`, hook: 'One packet, one century.', summary: 'The history of instant noodles.', angle: 'history', thumbnailConcept: 'packet and map', thumbnailText: 'HOW IT BEGAN', targetAudience: 'history fans', estimatedViews: '100K', competitionLevel: 'medium', viralScore: 80, reasoning: 'Strong nostalgia', keywords: ['maggi', 'history'] })) });
const ANALYSIS = { successfulPatterns: ['origin stories'], contentGaps: ['brand histories'], recommendedDirection: 'Tell the full history of famous food brands', titleFormulas: ['How X Conquered the World'], audienceInsights: ['nostalgia'], competitorWeaknesses: ['short videos'], trendingTopics: ['food history'], summary: 'Brand history videos perform well.' };

test('studio pipeline runs from analysis to montage timeline without external services', async () => {
  const originalFetch = globalThis.fetch;
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'GEMINI_API_KEYS', 'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'MONGODB_URI']) delete process.env[k];
  process.env.GUEST_MODE = 'true';
  process.env.DB_DIR = '/proc/nurauto-no-db'; // Vercel kabi: SQLite yo‘q
  const aiCalls: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const target = String(url instanceof Request ? url.url : url);
    if (target.startsWith('https://text.pollinations.ai')) {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      const reply = aiReply(body.messages[0]!.content, body.messages[1]!.content);
      aiCalls.push(body.messages[0]!.content.slice(0, 40));
      return target.endsWith('/openai') ? Response.json({ choices: [{ message: { content: reply } }] }) : new Response(reply);
    }
    if (target.startsWith('http://127.0.0.1')) return originalFetch(url, init);
    throw new Error(`Kutilmagan tashqi so‘rov: ${target}`);
  }) as typeof fetch;

  // Backend frontend tsconfig'idan tashqarida turadi: dinamik import uni
  // `next build` turini tekshirishga qo‘shmaydi.
  const backend = path.join(__dirname, '../../backend/src');
  const { createApp } = await import(path.join(backend, 'app.ts')) as { createApp: () => import('node:http').RequestListener & { listen: (port: number, host: string) => import('node:http').Server } };
  const { generateAccessToken } = await import(path.join(backend, 'modules/auth/jwt.ts')) as { generateAccessToken: (p: object) => string };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(r => server.once('listening', r));
  try {
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const jwt = generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' });
    const call = async <T>(path: string, body: unknown): Promise<T> => {
      const res = await originalFetch(`http://127.0.0.1:${address.port}${path}`, { method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json() as { success?: boolean; data?: T; message?: string; code?: string };
      assert.equal(res.status, 200, `${path}: ${res.status} ${json.message ?? ''} ${json.code ?? ''}`);
      return (json.data ?? json) as T;
    };

    // 1. Tadqiqot (YouTube natijasi o‘rniga tayyor ma’lumot) → AI tahlil
    const research = { niche: 'entire_history', language: 'en', videoCount: 2, averageViews: 50000, averageLikes: 900, averageComments: 80, keywords: [{ keyword: 'history', count: 2, percentage: 100 }, { keyword: 'maggi', count: 1, percentage: 50 }], titlePatterns: [{ pattern: 'The Entire History of X', count: 1, examples: ['The Entire History of Coca-Cola'] }], competitors: [], videos: [{ title: 'The Entire History of Coca-Cola', viewCount: 90000 }, { title: 'How Nutella Took Over', viewCount: 10000 }], generatedAt: '2026-12-09' };
    const analysis = await call<{ analysis: any }>('/ai/analyze', { research });
    assert.ok(analysis.analysis, 'tahlil bo‘sh');

    // 2. G‘oya
    const ideas = await call<{ ideas: any[] }>('/video-ideas/generate', { research, analysis: analysis.analysis });
    assert.ok(ideas.ideas.length > 0, 'g‘oya chiqmadi');
    const idea = ideas.ideas[0];

    // 3. Ssenariy
    const { script } = await call<{ script: Script }>('/script/generate', { idea, research, analysis: analysis.analysis, durationMinutes: 1, language: 'en' });
    assert.ok(script.structure.length >= 2, 'ssenariy qismlari kam');
    assert.ok(script.structure.every(p => p.audio.trim()), 'bo‘sh ovoz matni');

    // 4. Ovoz (TTS o‘rniga: har qism ~2.6 so‘z/soniya)
    const voiceover: VoiceoverResponse = {
      parts: script.structure.map(p => ({ part: p.part, text: p.audio, audioUrl: `/audio/p${p.part}.mp3`, voice: 'en-US-GuyNeural', language: 'en', size: 1000 })) as VoiceoverResponse['parts'],
      totalParts: script.structure.length, totalSize: 1000 * script.structure.length, language: 'en', generatedAt: '2026-12-09',
    } as VoiceoverResponse;
    const seconds = new Map(script.structure.map(p => [`/audio/p${p.part}.mp3`, p.audio.split(/\s+/).length / 2.6]));
    const measure = async (src: string) => seconds.get(src) ?? NaN;
    const measured = await scriptWithMeasuredAudio(script, voiceover, s => s, measure);

    // 5. Kadr promptlari (har biri ovoz bo‘lagiga bog‘langan)
    const { prompts } = await call<{ prompts: Array<{ partNumber: number; shotIndex: number; prompt: string; beatText?: string }> }>('/image/prompts', { script: measured, research, analysis: analysis.analysis, secondsPerShot: 5 });
    assert.ok(prompts.length >= script.structure.length, 'kadrlar kam');
    for (const part of measured.structure) {
      const beats = prompts.filter(p => p.partNumber === part.part).map(p => p.beatText ?? '');
      assert.equal(beats.join(' ').replace(/\s+/g, ' ').trim(), part.audio.replace(/\s+/g, ' ').trim(), `${part.part}-qism bo‘laklari ovozga teng emas`);
    }
    const items: FlowItem[] = prompts.map((p, i) => ({ id: `${p.partNumber}-${p.shotIndex}`, prompt: `#${String(i + 1).padStart(2, '0')} ${cleanSceneDescription(p.prompt) || p.prompt}`, mode: 'image', ...(p.beatText ? { beatText: p.beatText } : {}) }));

    // 6. Flow rasmlari (kengaytma ITEM xabarlari o‘rniga)
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const media = new Map<string, FlowMedia>(items.map(it => [it.id, { id: it.id, base64: png, mimeType: 'image/png', isVideo: false }]));
    const image = buildFlowResults(items, media, measured);
    image.sourceKind = 'script'; image.scriptSignature = scriptSignature(script); image.complete = true; image.orderVerified = true;
    assert.equal(image.totalImages, items.length);

    // 7. Miniatyura: konsept → Flow rasmi saqlanadi
    const { thumbnail } = await call<{ thumbnail: any }>('/thumbnail/generate', { idea, research, analysis: analysis.analysis });
    assert.ok(thumbnail.prompt && thumbnailPromptWithText(thumbnail).includes(thumbnail.prompt.slice(0, 20)));
    const work = { id: 'w1', thumbnail, thumbnailVersions: [] } as any;
    const saved = thumbnailWithImage(work, thumbnail, `data:image/png;base64,${png}`, 'flow');
    assert.ok(saved.thumbnail?.imageUrl?.startsWith('data:image/png'), 'miniatyura rasmi saqlanmadi');

    // 8. Montaj: ovoz va rasmlar vaqti
    const timeline = await buildSynchronizedTimeline(script, voiceover, image, measure, s => s, s => s);
    assert.equal(timeline.frames.length, items.length);
    const total = [...seconds.values()].reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(timeline.durationSec - total) < 1e-6);
    const last = timeline.frames.at(-1)!;
    assert.ok(Math.abs(last.startSec + last.durationSec - total) < 1e-6, 'oxirgi kadr ovoz bilan tugamaydi');
    assert.ok(timeline.frames.every(f => f.durationSec > 0 && f.voiceText.trim()));
    assert.ok(aiCalls.length >= 4, `AI chaqiruvlari: ${aiCalls.length}`);
  } finally {
    globalThis.fetch = originalFetch;
    process.env = env;
    await new Promise<void>(r => server.close(() => r()));
  }
});
