/**
 * Google AI Studio (Gemini API) text-to-speech, called straight from the browser.
 *
 * Why the browser: a Gemini WAV is ~48 KB per second, so a 1-2 minute part does not
 * fit Vercel's 4.5 MB function response, and long parts hit the 60 s timeout. The
 * Gemini API allows browser calls with the user's own AI Studio key (Settings →
 * "Gemini (AI)"). The key never leaves the user's browser except to Google.
 *
 * Free tier (AI Studio pricing page, Dec 2026): gemini-3.8-flash-tts,
 * gemini-3.8-flash-lite-tts, gemini-3.1-flash-tts-preview and
 * gemini-2.5-flash-preview-tts are "Free of charge" with daily limits.
 */

export const GEMINI_VOICE_PREFIX = 'gemini-';

export interface GeminiVoice {
  /** Prebuilt voice name used by the API (e.g. "Puck"). */
  name: string;
  gender: 'Male' | 'Female';
  /** Google's one-word descriptor. */
  tone: string;
}

/** Google's prebuilt voices (speech-generation docs). Gender is by ear, for the picker. */
export const GEMINI_VOICES: GeminiVoice[] = [
  { name: 'Puck', gender: 'Male', tone: 'Upbeat' },
  { name: 'Fenrir', gender: 'Male', tone: 'Excitable' },
  { name: 'Charon', gender: 'Male', tone: 'Informative' },
  { name: 'Orus', gender: 'Male', tone: 'Firm' },
  { name: 'Iapetus', gender: 'Male', tone: 'Clear' },
  { name: 'Algenib', gender: 'Male', tone: 'Gravelly' },
  { name: 'Achird', gender: 'Male', tone: 'Friendly' },
  { name: 'Zubenelgenubi', gender: 'Male', tone: 'Casual' },
  { name: 'Sadaltager', gender: 'Male', tone: 'Knowledgeable' },
  { name: 'Umbriel', gender: 'Male', tone: 'Easy-going' },
  { name: 'Kore', gender: 'Female', tone: 'Firm' },
  { name: 'Aoede', gender: 'Female', tone: 'Breezy' },
  { name: 'Leda', gender: 'Female', tone: 'Youthful' },
  { name: 'Zephyr', gender: 'Female', tone: 'Bright' },
  { name: 'Sulafat', gender: 'Female', tone: 'Warm' },
  { name: 'Despina', gender: 'Female', tone: 'Smooth' },
  { name: 'Laomedeia', gender: 'Female', tone: 'Upbeat' },
  { name: 'Achernar', gender: 'Female', tone: 'Soft' },
];

/** Speaking-style presets. `style` goes to speech_metadata (3.x) or a short prompt prefix (2.5). */
export const GEMINI_STYLES = {
  narrator:
    'A real human YouTube narrator recording a voiceover: warm, natural and engaging, conversational pacing with natural pauses, subtle emotion that follows the story. Not robotic, not over-acted.',
  gamer:
    'A real teenage YouTuber talking live into his mic while playing Roblox: casual, energetic, spontaneous, reacting to what happens on screen, natural laughs and quick excited bursts, like talking to friends. Not a narrator, not robotic.',
} as const;
export type GeminiStyle = keyof typeof GEMINI_STYLES;

export function isGeminiVoice(voiceId: string): boolean {
  return voiceId.startsWith(GEMINI_VOICE_PREFIX);
}

export function geminiVoiceId(name: string): string {
  return `${GEMINI_VOICE_PREFIX}${name}`;
}

/** "gemini-Puck" → "Puck"; an Edge voice id → a Gemini voice of the same gender. */
export function geminiVoiceName(voiceId: string, gender?: 'Male' | 'Female'): string {
  if (isGeminiVoice(voiceId)) {
    const name = voiceId.slice(GEMINI_VOICE_PREFIX.length);
    if (GEMINI_VOICES.some((v) => v.name === name)) return name;
  }
  const female = gender === 'Female' || /(Aria|Emma|Jenny|Madina|Svetlana|Dariya|Elvira|Dalia|Sonia|Ava)/i.test(voiceId);
  return female ? 'Sulafat' : 'Charon';
}

/** Keys may be typed comma-separated in Settings; each is tried in turn on quota errors. */
export function geminiKeys(raw: string | undefined | null): string[] {
  return (raw ?? '').split(/[,\s]+/).map((k) => k.trim()).filter((k) => k.length >= 20 && k.length <= 200);
}

/** Read the Gemini key the user saved in Settings (localStorage, same as SettingsContext). */
export function storedGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    const parsed = JSON.parse(localStorage.getItem('nurauto_settings_v1') || '{}') as { apiKeys?: { geminiKey?: string } };
    return typeof parsed.apiKeys?.geminiKey === 'string' ? parsed.apiKeys.geminiKey : '';
  } catch {
    return '';
  }
}

const API = 'https://generativelanguage.googleapis.com/v1beta';
/** Newest first. 3.x models use the Interactions API; 2.5 uses generateContent. */
const INTERACTION_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
const GENERATE_MODELS = ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];
export const SAMPLE_RATE = 24000;

export class GeminiTtsError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function isWav(bytes: Uint8Array): boolean {
  return bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
}

/** Raw 16-bit little-endian mono PCM from a WAV (data chunk) or from headerless PCM. */
export function pcmOf(bytes: Uint8Array): Uint8Array {
  if (!isWav(bytes)) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!);
    const size = view.getUint32(offset + 4, true);
    if (id === 'data') return bytes.subarray(offset + 8, Math.min(bytes.length, offset + 8 + size));
    offset += 8 + size + (size % 2);
  }
  return bytes.subarray(44);
}

/** Wrap 16-bit mono PCM in a WAV header. */
export function wavFromPcm(pcm: Uint8Array, sampleRate = SAMPLE_RATE): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

export function concatWav(parts: Uint8Array[]): Uint8Array {
  const pcms = parts.map(pcmOf);
  const total = pcms.reduce((n, p) => n + p.length, 0);
  const merged = new Uint8Array(total);
  let at = 0;
  for (const p of pcms) { merged.set(p, at); at += p.length; }
  return wavFromPcm(merged);
}

export function wavDurationSec(wav: Uint8Array): number {
  return pcmOf(wav).length / 2 / SAMPLE_RATE;
}

export function bytesToDataUrl(bytes: Uint8Array, mime = 'audio/wav'): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode(...bytes.subarray(i, i + step));
  return `data:${mime};base64,${btoa(bin)}`;
}

/** Split long text on sentence ends so each request stays well under the 8k-token input limit. */
export function splitForGemini(text: string, maxLen = 1400): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if (s.length > maxLen) {
      if (cur) { out.push(cur); cur = ''; }
      for (let i = 0; i < s.length; i += maxLen) out.push(s.slice(i, i + maxLen));
    } else if ((cur ? cur.length + 1 : 0) + s.length > maxLen) {
      out.push(cur); cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

async function postJson(url: string, key: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new GeminiTtsError('Google AI Studio’ga ulanib bo‘lmadi (internet yoki VPN).');
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new GeminiTtsError(`Gemini TTS HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`, res.status);
  }
  return res.json();
}

function audioFromInteraction(json: unknown): Uint8Array | null {
  const j = json as { output_audio?: { data?: string }; steps?: Array<{ type?: string; content?: Array<{ type?: string; data?: string }> }> };
  if (typeof j?.output_audio?.data === 'string') return base64ToBytes(j.output_audio.data);
  const blocks = (j?.steps ?? []).filter((s) => s?.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c?.type === 'audio' && typeof c.data === 'string');
  const last = blocks[blocks.length - 1];
  return last?.data ? base64ToBytes(last.data) : null;
}

function audioFromGenerate(json: unknown): Uint8Array | null {
  const j = json as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string }; inline_data?: { data?: string } }> } }> };
  const part = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data || p.inline_data?.data);
  const data = part?.inlineData?.data ?? part?.inline_data?.data;
  return data ? base64ToBytes(data) : null;
}

export interface GeminiTtsOptions {
  key: string;
  voice: string;
  style?: GeminiStyle | string;
  signal?: AbortSignal;
}

function styleText(style?: GeminiStyle | string): string {
  if (!style) return GEMINI_STYLES.narrator;
  return (GEMINI_STYLES as Record<string, string>)[style] ?? style;
}

/** One request (text ≤ ~1400 chars). Tries every key × model until one returns audio. Returns WAV bytes. */
export async function geminiSpeakChunk(text: string, opts: GeminiTtsOptions): Promise<{ wav: Uint8Array; model: string }> {
  const keys = geminiKeys(opts.key);
  if (!keys.length) throw new GeminiTtsError('Google AI Studio (Gemini) API kaliti kiritilmagan. Sozlamalar → Gemini kaliti.', 401);
  const style = styleText(opts.style);
  let lastError: unknown = null;
  for (const key of keys) {
    for (const model of INTERACTION_MODELS) {
      try {
        const json = await postJson(`${API}/interactions`, key, {
          model,
          input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: opts.voice }] },
        }, opts.signal);
        const audio = audioFromInteraction(json);
        if (audio && audio.length > 1000) return { wav: isWav(audio) ? audio : wavFromPcm(audio), model };
        lastError = new GeminiTtsError(`${model} ovoz qaytarmadi.`);
      } catch (e) {
        if (opts.signal?.aborted) throw e;
        lastError = e;
        if (e instanceof GeminiTtsError && (e.status === 401 || e.status === 403)) break; // bad key → next key
      }
    }
    for (const model of GENERATE_MODELS) {
      try {
        const json = await postJson(`${API}/models/${model}:generateContent`, key, {
          contents: [{ role: 'user', parts: [{ text: `Read the following text aloud exactly as written. Delivery: ${style}\n\n${text}` }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.voice } } } },
        }, opts.signal);
        const audio = audioFromGenerate(json);
        if (audio && audio.length > 1000) return { wav: isWav(audio) ? audio : wavFromPcm(audio), model };
        lastError = new GeminiTtsError(`${model} ovoz qaytarmadi.`);
      } catch (e) {
        if (opts.signal?.aborted) throw e;
        lastError = e;
        if (e instanceof GeminiTtsError && (e.status === 401 || e.status === 403)) break;
      }
    }
  }
  if (lastError instanceof GeminiTtsError && lastError.status === 429) throw new GeminiTtsError('Google AI Studio bepul kunlik limiti tugadi (429). Ertaga yoki boshqa kalit bilan urinib ko‘ring.', 429);
  throw lastError instanceof Error ? lastError : new GeminiTtsError('Gemini TTS ishlamadi.');
}

/** Whole text → list of WAV chunks (one per request) plus a merged WAV. */
export async function geminiSpeak(text: string, opts: GeminiTtsOptions): Promise<{ chunks: Uint8Array[]; merged: Uint8Array; model: string }> {
  const pieces = splitForGemini(text);
  if (!pieces.length) throw new GeminiTtsError('Matn bo‘sh.');
  const chunks: Uint8Array[] = [];
  let model = '';
  for (const piece of pieces) {
    const r = await geminiSpeakChunk(piece, opts);
    chunks.push(r.wav);
    model = r.model;
  }
  return { chunks, merged: chunks.length === 1 ? chunks[0]! : concatWav(chunks), model };
}
