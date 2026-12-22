/**
 * Google AI Studio (Gemini TTS) voices, styles and WAV helpers.
 *
 * The audio itself is made on aistudio.google.com/generate-speech by the Chrome
 * extension (lib/aistudio-tts.ts), the same way Flow images are made: no API key.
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
  documentary:
    'A real human history documentary narrator, like the big "entire history of" YouTube channels: confident, clear and curious storytelling, varied rhythm, natural breaths and pauses before key dates and twists, light warmth and wonder. Sounds like a person, not a robot or a news anchor.',
  horror:
    'A real human horror storyteller recording late at night: low, calm, intimate voice that slowly builds suspense, natural pauses and breaths, quieter on the scary details, never theatrical or robotic.',
  war:
    'A real human war-story narrator: steady, serious and respectful, gripping pacing that speeds up in battle moments and slows down on the human cost, natural breaths and pauses. Not robotic, not over-acted.',
  animation:
    'A real human storyteller voicing a 2D animated YouTube video: lively, expressive and friendly, smiling voice with natural pacing and small pauses for jokes and reveals. Not robotic, not cartoonish.',
} as const;
export type GeminiStyle = keyof typeof GEMINI_STYLES;

/** Which human speaking style each niche's voice uses on AI Studio. */
export function geminiStyleForNiche(niche?: string | null): GeminiStyle {
  switch (niche) {
    case 'entire_history': case 'history': case 'Full History Documentaries': case 'Uncover History': return 'documentary';
    case 'horror': case 'horror_espanol': case 'Horror Stories': case 'Horror Español': return 'horror';
    case 'war_stories': case 'War Stories': return 'war';
    case 'vault_verse': case '2D Animation': return 'animation';
    case 'roblox': case 'Roblox Gaming': return 'gamer';
    default: return 'narrator';
  }
}

/**
 * The slider values (speed / pitch / volume) can't be set on the AI Studio page,
 * so they are added to the style as plain words the voice follows.
 */
export function styleWithDelivery(style: string, settings?: { rate?: number; pitch?: number; volume?: number }): string {
  const extra: string[] = [];
  const rate = settings?.rate ?? 0, pitch = settings?.pitch ?? 0, volume = settings?.volume ?? 0;
  if (rate >= 25) extra.push('Speak noticeably faster than usual.');
  else if (rate >= 8) extra.push('Speak a little faster than usual.');
  else if (rate <= -25) extra.push('Speak noticeably slower than usual.');
  else if (rate <= -8) extra.push('Speak a little slower than usual.');
  if (pitch >= 15) extra.push('Use a slightly higher, brighter voice.');
  else if (pitch <= -15) extra.push('Use a slightly deeper voice.');
  if (volume >= 15) extra.push('Project the voice a bit more.');
  else if (volume <= -15) extra.push('Keep the voice soft and close to the mic.');
  return extra.length ? `${style} ${extra.join(' ')}` : style;
}

/** Default AI Studio voice for a niche (all are natural human-sounding voices). */
export function defaultGeminiVoiceId(niche?: string | null): string {
  const style = geminiStyleForNiche(niche);
  return geminiVoiceId(style === 'gamer' ? 'Puck' : style === 'animation' ? 'Achird' : style === 'horror' ? 'Algenib' : 'Charon');
}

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
    // Bodi is an AI Studio catalog voice, not an asserted Gemini API voice.
    if (name === 'Bodi') return name;
    if (GEMINI_VOICES.some((v) => v.name === name)) return name;
  }
  const female = gender === 'Female' || /(Aria|Emma|Jenny|Madina|Svetlana|Dariya|Elvira|Dalia|Sonia|Ava)/i.test(voiceId);
  return female ? 'Sulafat' : 'Charon';
}

export const SAMPLE_RATE = 24000;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataUrlToBytes(url: string): Uint8Array {
  return base64ToBytes(url.slice(url.indexOf(',') + 1));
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

/** Sample rate / channels / bits from a WAV header (defaults: Gemini's 24 kHz mono 16-bit). */
export function wavFormat(bytes: Uint8Array): { sampleRate: number; channels: number; bits: number } {
  const fallback = { sampleRate: SAMPLE_RATE, channels: 1, bits: 16 };
  if (!isWav(bytes)) return fallback;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!);
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ' && offset + 24 <= bytes.length) return { channels: view.getUint16(offset + 10, true) || 1, sampleRate: view.getUint32(offset + 12, true) || SAMPLE_RATE, bits: view.getUint16(offset + 22, true) || 16 };
    offset += 8 + size + (size % 2);
  }
  return fallback;
}

/** Join WAV chunks (same format as the first one). */
export function concatWav(parts: Uint8Array[]): Uint8Array {
  const fmt = parts[0] ? wavFormat(parts[0]) : { sampleRate: SAMPLE_RATE, channels: 1, bits: 16 };
  const pcms = parts.map(pcmOf);
  const total = pcms.reduce((n, p) => n + p.length, 0);
  const merged = new Uint8Array(total);
  let at = 0;
  for (const p of pcms) { merged.set(p, at); at += p.length; }
  const out = wavFromPcm(merged, fmt.sampleRate);
  const v = new DataView(out.buffer);
  v.setUint16(22, fmt.channels, true); v.setUint32(28, fmt.sampleRate * fmt.channels * fmt.bits / 8, true);
  v.setUint16(32, fmt.channels * fmt.bits / 8, true); v.setUint16(34, fmt.bits, true);
  return out;
}

export function wavDurationSec(wav: Uint8Array): number {
  const f = wavFormat(wav);
  return pcmOf(wav).length / (f.channels * f.bits / 8) / f.sampleRate;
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
