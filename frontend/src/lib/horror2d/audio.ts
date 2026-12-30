'use client';

// Helpers for joining several voice clips (WAV/PCM from AI Studio) into one WAV file.

export function splitIntoChunks(text: string, maxLen = 900): string[] {
  const sentences = text.replace(/\r/g, '').split(/(?<=[.!?…।])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && cur.length + 1 + s.length > maxLen) { chunks.push(cur); cur = ''; }
    if (s.length > maxLen) {
      for (let i = 0; i < s.length; i += maxLen) chunks.push(s.slice(i, i + maxLen));
      continue;
    }
    cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function encodeWav16(channels: Float32Array[], sampleRate: number): Uint8Array {
  const n = channels[0]?.length ?? 0;
  const ch = channels.length || 1;
  const out = new Uint8Array(44 + n * ch * 2);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, channels[c]![i] ?? 0));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
  }
  return out;
}

/** Decodes every part, joins them (mono, first part's sample rate, short pause between) and returns a 16-bit WAV. */
export async function concatAudioToWav(parts: Uint8Array[], pauseSec = 0.25): Promise<{ bytes: Uint8Array; duration: number; intervals: {start:number;end:number}[] }> {
  if (!parts.length) throw new Error('Ovoz bo‘laklari yo‘q.');
  const ac = new AudioContext();
  try {
    const bufs: AudioBuffer[] = [];
    for (const p of parts) bufs.push(await ac.decodeAudioData(p.slice().buffer as ArrayBuffer));
    const rate = bufs[0]!.sampleRate;
    const pause = Math.round(pauseSec * rate);
    const mono = bufs.map(b => {
      if (b.numberOfChannels === 1) return b.getChannelData(0);
      const m = new Float32Array(b.length);
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < m.length; i++) m[i]! += d[i]! / b.numberOfChannels; }
      return m;
    });
    const total = mono.reduce((s, m) => s + m.length, 0) + pause * (mono.length - 1);
    const all = new Float32Array(total);
    let o = 0;
    const intervals = mono.map((m, i) => { const start=o/rate; all.set(m, o); o += m.length + (i < mono.length - 1 ? pause : 0); return {start,end:o/rate}; });
    return { bytes: encodeWav16([all], rate), duration: total / rate, intervals };
  } finally { await ac.close().catch(()=>undefined); }
}

