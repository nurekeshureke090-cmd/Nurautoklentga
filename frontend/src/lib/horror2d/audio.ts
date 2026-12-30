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

/** Parse PCM safely without resampling through WebAudio; long Piper projects avoid hundreds of decoded buffers. */
export function pcm16Mono(bytes:Uint8Array):{rate:number;data:Uint8Array}|null{
 if(bytes.length<44)return null;const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=(i:number)=>String.fromCharCode(bytes[i]!,bytes[i+1]!,bytes[i+2]!,bytes[i+3]!);
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE')return null;
 let rate=0,ok=false,data:Uint8Array|undefined;
 for(let i=12;i+8<=bytes.length;){const len=v.getUint32(i+4,true);if(i+8+len>bytes.length)return null;
  if(tag(i)==='fmt '&&len>=16){ok=v.getUint16(i+8,true)===1&&v.getUint16(i+10,true)===1&&v.getUint16(i+22,true)===16;rate=v.getUint32(i+12,true);}
  if(tag(i)==='data')data=bytes.subarray(i+8,i+8+len);
  i+=8+len+(len%2);
 }
 return ok&&rate>0&&data&&data.length%2===0?{rate,data}:null;
}
function joinPcm16(parts:{rate:number;data:Uint8Array}[],pauseSec:number,target?:number){
 const rate=parts[0]!.rate,dry=parts.reduce((n,p)=>n+p.data.length/2,0);
 // Use silence only within a bounded range. Do not truncate, loop, or artificially extend the story.
 const gap=target&&parts.length>1?Math.max(.12,Math.min(1.8,(target-dry/rate)/(parts.length-1))):pauseSec;
 const pause=Math.round(gap*rate),total=dry+pause*(parts.length-1);
 const out=new Uint8Array(44+total*2);out.set(encodeWav16([new Float32Array(0)],rate));
 const view=new DataView(out.buffer);view.setUint32(4,out.length-8,true);view.setUint32(40,total*2,true);
 let offset=0;const intervals=parts.map((p,i)=>{const start=offset/rate;out.set(p.data,44+offset*2);offset+=p.data.length/2+(i<parts.length-1?pause:0);return {start,end:offset/rate};});
 return {bytes:out,duration:total/rate,intervals};
}
/** Decodes every part, joins them (mono, first part's sample rate, short pause between) and returns a 16-bit WAV. */
export async function concatAudioToWav(parts: Uint8Array[], pauseSec = 0.25,targetSeconds?:number): Promise<{ bytes: Uint8Array; duration: number; intervals: {start:number;end:number}[] }> {
  if (!parts.length) throw new Error('Ovoz bo‘laklari yo‘q.');
  const pcm=parts.map(pcm16Mono);
  if(pcm.every((p):p is NonNullable<typeof p>=>!!p&&p.rate===pcm[0]?.rate))return joinPcm16(pcm,pauseSec,targetSeconds);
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

