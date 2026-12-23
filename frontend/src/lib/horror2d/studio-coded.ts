'use client';

import type { StudioWork } from '@/lib/unified-studio';
import { audioFileUrl } from '@/lib/api';
import { narrationOf } from '@/lib/synchronized-timeline';
import { encodeWav16 } from './audio';
import { generateUniqueCast } from './cast';
import { buildStoryboard, planCast } from './storyboard';
import type { HorrorTextAI } from './text-ai';
import type { HorrorIdea, HorrorProject, Shot } from './types';

export interface NarrationChunk { part: number; src: string }
export interface DecodedNarrationPart { part: number; duration: number }
export interface HorrorCue { time: number; kind: 'step' | 'door' | 'whoosh' | 'impact' | 'scream'; volume: number }
export interface PreparedCodedHorror {
  project: Pick<HorrorProject, 'shots' | 'cast' | 'style'>;
  audio: { bytes: Uint8Array; mimeType: string };
  duration: number;
  narrationDuration: number;
  cues: HorrorCue[];
}

/** Validate identity without modifying an old work, media, audio or its Flow state. */
export function codedNarrationChunks(work: StudioWork): NarrationChunk[] {
  const {script, voiceover} = work;
  if (!script?.structure?.length || !voiceover || voiceover.sceneProjectId) throw new Error('Shu ish uchun tasdiqlangan ssenariy va ssenariy ovozi kerak.');
  const partIds = new Set(script.structure.map(p => p.part));
  if (partIds.size !== script.structure.length || voiceover.parts.length !== partIds.size || new Set(voiceover.parts.map(p => p.part)).size !== voiceover.parts.length || voiceover.parts.some(p => !partIds.has(p.part))) throw new Error('Ovoz va ssenariy qismlari soni yoki tartibi mos emas. Eski ovozlar saqlangan.');
  const chunks: NarrationChunk[] = [];
  for (const part of script.structure) {
    const voice = voiceover.parts.find(p => p.part === part.part);
    const text = narrationOf(part);
    if (!text || !voice || voice.text.trim() !== text) throw new Error(`${part.part}-qism matni va ovozi mos emas. Mavjud ovoz o‘zgartirilmagan.`);
    if ((voice.chunks ?? 1) > 1 && !voice.audioChunks?.length) throw new Error(`${part.part}-qismning eski ovoz bo‘laklari alohida saqlanmagan; ovozni aralashtirib bo‘lmaydi.`);
    const urls = voice.audioChunks?.length ? voice.audioChunks : voice.audioUrl ? [voice.audioUrl] : [];
    if (voice.chunks && urls.length !== voice.chunks) throw new Error(`${part.part}-qism ovoz bo‘laklari to‘liq emas. Mavjud ovoz o‘zgartirilmagan.`);
    if (!urls.length || urls.some(url => !url)) throw new Error(`${part.part}-qism ovozi topilmadi.`);
    for (const url of urls) chunks.push({part:part.part,src:audioFileUrl(url)});
  }
  return chunks;
}

/** Shot timings follow decoded audio; shorter narration leaves a disclosed silent tail. */
export function codedHorrorShots(work: StudioWork, parts: DecodedNarrationPart[], cast: HorrorProject['cast']): { shots: Shot[]; duration: number; narrationDuration: number } {
  if (!work.script?.structure.length || parts.length !== work.script.structure.length) throw new Error('Ssenariy va ovoz qismlari mos emas.');
  if (!Number.isFinite(work.durationMinutes) || work.durationMinutes < 1 || work.durationMinutes > 20) throw new Error('Bu sinov 1–20 daqiqalik ishlarni qo‘llaydi.');
  const duration = work.durationMinutes * 60;
  if (!Number.isInteger(duration)) throw new Error('Video davomiyligi to‘liq soniyada bo‘lishi kerak.');
  const narrationDuration = parts.reduce((sum, p) => sum + p.duration, 0);
  if (parts.some((p,i) => p.part !== work.script!.structure[i]!.part || !Number.isFinite(p.duration) || p.duration <= 0)) throw new Error('Ovoz vaqtlari noto‘g‘ri.');
  if (narrationDuration > duration + 1e-9) throw new Error(`Ovoz ${narrationDuration.toFixed(1)} soniya, tanlangan video ${duration} soniya. Ovoz kesilmaydi: video davomiyligini oshiring yoki mos ovozdan foydalaning. Eski ovoz saqlanadi.`);
  let cursor = 0; const shots: Shot[] = [];
  for (let i=0;i<parts.length;i++) {
    const part = work.script.structure[i]!, len = parts[i]!.duration;
    const local = buildStoryboard(narrationOf(part), len, cast, {style:'cutout_ink',seed:`${work.id}:${part.part}`,language:work.voice.language === 'uz' ? 'uz' : 'en'});
    if (!local.length || Math.abs(local[0]!.start)>0.001 || Math.abs(local.at(-1)!.end-len)>0.001 || local.some((s,n)=>s.end<=s.start || (n>0 && Math.abs(s.start-local[n-1]!.end)>.001))) throw new Error(`${part.part}-qism kadr rejasini tuzib bo‘lmadi.`);
    shots.push(...local.map(s=>({...s,start:s.start+cursor,end:s.end+cursor})));
    cursor += len;
  }
  // Repeat the last visual in bounded shots for any explicitly approved silent tail.
  while (cursor < duration && shots.length) {
    const end = Math.min(duration, cursor + 4);
    shots.push({...shots[shots.length - 1]!, start: cursor, end});
    cursor = end;
  }
  return {shots,duration,narrationDuration};
}

/** Small, varied automatic effects; keyword/pose timing is approximate. */
export function codedHorrorCues(shots: readonly Shot[]): HorrorCue[] {
  const cues: HorrorCue[] = []; let lastStep=-5, lastScare=-8, lastDoor=-5;
  for (const shot of shots) {
    if (!Number.isFinite(shot.start) || shot.end <= shot.start) continue;
    if (shot.vfx?.includes('shake') && shot.start-lastScare>=3) {
      cues.push({time:shot.start,kind:'whoosh',volume:.07},{time:shot.start+.1,kind:'impact',volume:.07},{time:shot.start+.18,kind:'scream',volume:.025}); lastScare=shot.start;
    } else if (shot.kind==='insert' && shot.insert?.kind==='door' && shot.start-lastDoor>=3) {
      cues.push({time:shot.start,kind:'door',volume:.035}); lastDoor=shot.start;
    } else if (shot.actors?.some(a=>a.posture==='walking') && shot.start-lastStep>=1) {
      cues.push({time:shot.start+.2,kind:'step',volume:.045}); lastStep=shot.start;
    }
  }
  return cues;
}

/** Mix into a separate output buffer; the customer's original PCM is never edited. */
export function mixCodedHorrorAudio(voice: Float32Array, rate: number, cues: readonly HorrorCue[], limitSeconds = voice.length / rate): Float32Array {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 192000) throw new Error('Audio formati noto‘g‘ri.');
  const out = voice.slice();
  const limit = Number.isFinite(limitSeconds) ? Math.max(0, Math.min(out.length, Math.floor(limitSeconds * rate))) : 0;
  for (const cue of cues) {
    if (!Number.isFinite(cue.time) || cue.time<0 || !Number.isFinite(cue.volume) || cue.volume<0 || cue.volume>.2) continue;
    const start=Math.floor(cue.time*rate), seconds=cue.kind==='door'?1.1:cue.kind==='scream'?.65:cue.kind==='impact'?.5:cue.kind==='step'?.18:.55;
    let seed=137,phase=0;
    for(let j=0;j<seconds*rate && start+j<limit;j++) {
      const t=j/rate; seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const noise=(seed>>>0)/0xffffffff*2-1;
      const env=Math.min(1,t/.02)*Math.exp(-t*(cue.kind==='door'?2:cue.kind==='scream'?3:9));
      const hz=cue.kind==='scream'?550+120*Math.sin(t*8):cue.kind==='door'?230+75*t:cue.kind==='step'?90:cue.kind==='impact'?65:300;
      phase+=2*Math.PI*hz/rate;
      const wave=cue.kind==='whoosh' ? noise*.55 : cue.kind==='scream' ? Math.sin(phase)*.65+Math.sin(phase*2)*.2 : Math.sin(phase)*.8+noise*.08;
      const sample=out[start+j]!+wave*env*cue.volume;out[start+j]=Math.max(-1,Math.min(1,sample));
    }
  }
  return out;
}

/** Bounded, explicit operation. No project writes and no Flow/image/video generator requests. */
export async function prepareCodedHorror(work: StudioWork, ai: HorrorTextAI, signal: AbortSignal, progress: (message: string) => void, get: typeof fetch = fetch, approveSilentTail: (seconds: number) => boolean = () => false): Promise<PreparedCodedHorror> {
  const urls=codedNarrationChunks(work);
  if (typeof AudioContext==='undefined') throw new Error('Brauzer audio dekodlashni qo‘llamaydi.');
  const ac=new AudioContext();
  try {
    const decoded: Array<{part:number; buffer:AudioBuffer}> = [];
    for (let i=0;i<urls.length;i++) {
      if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError');
      progress(`Ovoz tekshirilmoqda: ${i+1}/${urls.length}…`);
      const response=await get(urls[i]!.src,{signal});if(!response.ok)throw new Error(`${urls[i]!.part}-qism ovozi ochilmadi. Mavjud ovoz o‘zgarmaydi.`);
      const buffer=await ac.decodeAudioData(await response.arrayBuffer());
      if (buffer.sampleRate !== ac.sampleRate) throw new Error('Ovoz namunasi chastotasi mos kelmadi.');
      if (!Number.isFinite(buffer.duration) || buffer.duration<=0) throw new Error('Ovoz davomiyligini aniqlab bo‘lmadi.');
      decoded.push({part:urls[i]!.part,buffer});
    }
    if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError');
    const durations=work.script!.structure.map(part=>({part:part.part,duration:decoded.filter(x=>x.part===part.part).reduce((n,x)=>n+x.buffer.duration,0)}));
    // Validate duration before making an AI request.
    const preliminary = codedHorrorShots(work,durations,[]);
    const silentTail = preliminary.duration - preliminary.narrationDuration;
    if (silentTail > 5 && !approveSilentTail(silentTail)) throw new DOMException('Bekor qilindi','AbortError');
    if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError');
    const text=work.script!.structure.map(narrationOf).join('\n');
    const idea:HorrorIdea={subgenre:'family_secret',format:'film',title:work.idea?.title || work.script!.title,hook:work.idea?.hook || work.script!.hook || '',twistHint:''};
    progress('Tanlangan AI qahramonlarni rejalashtirmoqda…');
    const language=work.voice.language;
    const roles=await planCast(idea,text,language,ai,signal,()=>progress('AI javobi o‘qilmadi, qahramonlar qayta so‘ralmoqda…'));
    if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError');
    const cast=generateUniqueCast(work.id,roles).map(c=>({...c,heightScale:c.role==='ghost'?1.36:c.role==='child'?.54:.68}));
    const plan=codedHorrorShots(work,durations,cast), rate=ac.sampleRate;
    const voice=new Float32Array(Math.round(plan.duration*rate));let offset=0;
    for (const {buffer} of decoded) {
      const n=Math.min(buffer.length,voice.length-offset);
      for(let channel=0;channel<buffer.numberOfChannels;channel++) {const data=buffer.getChannelData(channel);for(let j=0;j<n;j++)voice[offset+j]!+=data[j]!/buffer.numberOfChannels;}
      offset+=n;
    }
    const cues=codedHorrorCues(plan.shots).filter(cue => cue.time < plan.narrationDuration);
    progress('Avtomatik ovoz effektlari tayyorlanmoqda…');
    const mixed=mixCodedHorrorAudio(voice,rate,cues,plan.narrationDuration);
    return {project:{shots:plan.shots,cast,style:'cutout_ink'},audio:{bytes:encodeWav16([mixed],rate),mimeType:'audio/wav'},duration:plan.duration,narrationDuration:plan.narrationDuration,cues};
  } finally { void ac.close(); }
}
