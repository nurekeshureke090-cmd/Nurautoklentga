/**
 * Word-level voice sync: each picture starts exactly when the narrator says
 * the first word of its beat, not at a word-count estimate.
 *
 * Word times come from Whisper running in the user's own browser
 * (transformers.js, free, no API key). The library is loaded from a CDN at
 * runtime so it never enters the Next.js/Vercel bundle, and the model is
 * cached by the browser after the first download. If anything fails, callers
 * fall back to the old proportional timing.
 */

export interface WordTime { text: string; start: number; end: number }

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

/** Lower-case letters/digits only, so "BC," and "bc" match. */
export function normalizeWord(word: string): string {
  return word.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

export function tokenize(text: string): string[] {
  return text.split(/\s+/).map(normalizeWord).filter(Boolean);
}

/**
 * Align script tokens to recognised words (longest common subsequence) and
 * return the recognised start time for every script token that matched.
 */
export function alignTokens(script: string[], heard: WordTime[]): Array<number | null> {
  const h = heard.map((w) => normalizeWord(w.text));
  const n = script.length, m = h.length;
  // DP over (n+1)*(m+1); narration parts are a few hundred words at most.
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = script[i] === h[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: Array<number | null> = new Array(n).fill(null);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (script[i] === h[j]) { out[i] = heard[j]!.start; i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/**
 * Start second (relative to the part's audio) of every beat. Beat 0 always
 * starts at 0. Returns null when too few words matched to trust the result.
 */
export function beatStartsFromWords(beats: string[], heard: WordTime[], partDuration: number, minMatch = 0.5): number[] | null {
  if (!beats.length || !heard.length || !(partDuration > 0)) return null;
  const beatTokens = beats.map(tokenize);
  const script = beatTokens.flat();
  if (!script.length) return null;
  const times = alignTokens(script, heard);
  const matched = times.filter((t) => t !== null).length;
  if (matched / script.length < minMatch) return null;
  // Fill unmatched tokens by interpolating between matched neighbours.
  const filled = times.slice();
  for (let k = 0; k < filled.length; k++) {
    if (filled[k] !== null) continue;
    let a = k - 1; while (a >= 0 && times[a] === null) a--;
    let b = k + 1; while (b < times.length && times[b] === null) b++;
    const ta = a >= 0 ? times[a]! : 0, tb = b < times.length ? times[b]! : partDuration;
    const ia = a >= 0 ? a : -1, ib = b < times.length ? b : times.length;
    filled[k] = ta + (tb - ta) * (k - ia) / (ib - ia);
  }
  const starts: number[] = [];
  let index = 0;
  for (const tokens of beatTokens) {
    starts.push(starts.length === 0 ? 0 : Math.min(partDuration, Math.max(0, filled[index] ?? 0)));
    index += tokens.length;
  }
  // Keep beats in order and at least 0.4 s long so a misheard word cannot
  // swallow a picture.
  for (let k = 1; k < starts.length; k++) starts[k] = Math.max(starts[k]!, starts[k - 1]! + 0.4);
  if (starts[starts.length - 1]! >= partDuration) return null;
  return starts;
}

type Transcriber = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ chunks?: Array<{ text: string; timestamp: [number, number | null] }> }>;
let transcriber: Promise<Transcriber> | null = null;

/** Multilingual Whisper with word timestamps (same setup as the official transformers.js demo, WASM q8). */
export const WHISPER_MODEL = 'onnx-community/whisper-base_timestamped';

async function loadTranscriber(): Promise<Transcriber> {
  if (transcriber) return transcriber;
  transcriber = (async () => {
    const lib = await import(/* webpackIgnore: true */ TRANSFORMERS_CDN) as { pipeline: (task: string, model: string, options?: Record<string, unknown>) => Promise<Transcriber> };
    return lib.pipeline('automatic-speech-recognition', WHISPER_MODEL, { dtype: 'q8', device: 'wasm' });
  })();
  transcriber.catch(() => { transcriber = null; });
  return transcriber;
}

/** Decode any browser-playable audio to 16 kHz mono samples for Whisper. */
async function decode16k(src: string): Promise<Float32Array> {
  const data = await (await fetch(src)).arrayBuffer();
  const ctx = new AudioContext();
  try {
    const buffer = await ctx.decodeAudioData(data);
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(buffer.duration * 16000)), 16000);
    const node = offline.createBufferSource();
    node.buffer = buffer; node.connect(offline.destination); node.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally { void ctx.close(); }
}

/** Recognise words with timestamps in one audio file (URL, blob: or data:). */
export async function transcribeWords(src: string, language?: string): Promise<WordTime[] | null> {
  if (typeof window === 'undefined') return null;
  try {
    const [run, audio] = await Promise.all([loadTranscriber(), decode16k(src)]);
    const lang = (language || 'en').slice(0, 2).toLowerCase();
    const result = await run(audio, { return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5, language: lang, task: 'transcribe' });
    const words = (result.chunks ?? []).map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] })).filter((w) => w.text && Number.isFinite(w.start));
    return words.length ? words : null;
  } catch (error) {
    console.warn('[word-sync] Whisper failed, using proportional timing', error);
    return null;
  }
}
