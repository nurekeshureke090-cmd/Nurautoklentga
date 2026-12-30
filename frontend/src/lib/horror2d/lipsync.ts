import {pcm16Mono} from './audio';
// Voice amplitude -> mouth openness (0..1) per video frame.

export interface VoiceAnalysis { duration: number; mouth: Float32Array }

export async function analyzeVoice(bytes: Uint8Array | ArrayBuffer, fps = 30): Promise<VoiceAnalysis> {
  const pcm=pcm16Mono(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes));
  if(pcm){const view=new DataView(pcm.data.buffer,pcm.data.byteOffset,pcm.data.byteLength),n=pcm.data.length/2,step=pcm.rate/fps;const mouth=new Float32Array(Math.ceil(n/step));let peak=1e-6;
   for(let f=0;f<mouth.length;f++){const a=Math.floor(f*step),b=Math.min(n,Math.floor((f+1)*step));let sum=0;for(let i=a;i<b;i++){const x=view.getInt16(i*2,true)/32768;sum+=x*x;}mouth[f]=Math.sqrt(sum/Math.max(1,b-a));peak=Math.max(peak,mouth[f]!);}
   let prev=0;for(let f=0;f<mouth.length;f++){let v=Math.min(1,mouth[f]!/peak*1.35);v=v<.1?0:(v-.1)/.9;prev+=(v-prev)*(v>prev?.7:.4);mouth[f]=prev<.04?0:prev;}return {duration:n/pcm.rate,mouth};
  }
  const copy = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes.slice(0);
  const AC: typeof AudioContext | undefined =
    typeof AudioContext !== 'undefined' ? AudioContext
      : (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) throw new Error('Brauzer audio dekodlashni qo‘llab-quvvatlamaydi');
  const ac = new AC();
  let buf: AudioBuffer;
  try {
    buf = await ac.decodeAudioData(copy as ArrayBuffer);
  } finally {
    await ac.close().catch(()=>undefined);
  }
  return { duration: buf.duration, mouth: mouthFromSamples(buf.getChannelData(0), buf.sampleRate, fps) };
}

/** Pure DSP part (testable without WebAudio). */
export function mouthFromSamples(data: Float32Array, sampleRate: number, fps = 30): Float32Array {
  const frames = Math.max(1, Math.ceil((data.length / sampleRate) * fps));
  const step = sampleRate / fps;
  const rms = new Float32Array(frames);
  let peak = 1e-6;
  for (let f = 0; f < frames; f += 1) {
    const a = Math.floor(f * step), b = Math.min(data.length, Math.floor((f + 1) * step));
    let s = 0;
    for (let i = a; i < b; i += 1) s += data[i]! * data[i]!;
    const v = b > a ? Math.sqrt(s / (b - a)) : 0;
    rms[f] = v;
    if (v > peak) peak = v;
  }
  const out = new Float32Array(frames);
  const gate = 0.1;
  let prev = 0;
  for (let f = 0; f < frames; f += 1) {
    const n = Math.min(1, (rms[f]! / peak) * 1.35);
    const gated = n < gate ? 0 : Math.min(1, (n - gate) / (1 - gate));
    prev = prev + (gated - prev) * (gated > prev ? 0.7 : 0.4); // fast attack, slower release
    out[f] = prev < 0.04 ? 0 : prev;
  }
  return out;
}

export function mouthAt(mouth: Float32Array | null, frame: number): number {
  if (!mouth || mouth.length === 0) return 0;
  const i = Math.max(0, Math.min(mouth.length - 1, Math.floor(frame)));
  return mouth[i] ?? 0;
}

