'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { StudioWork } from '@/lib/unified-studio';
import { createHorrorTextAI, type HorrorAiMode } from '@/lib/horror2d/text-ai';
import { renderFrame } from '@/lib/horror2d/render';
import { prepareCodedHorror, type PreparedCodedHorror } from '@/lib/horror2d/studio-coded';

type RunTask = (kind: string, task: (progress: (message: string) => void) => Promise<void>) => Promise<void>;

/** Separate in-memory render; never writes to an existing Studio project or starts Flow. */
export default function StudioCodedHorror({work, mode, onModeChange, runTask, disabled, active, progress}: {
  work: StudioWork; mode: HorrorAiMode; onModeChange: (mode: HorrorAiMode) => void; runTask: RunTask; disabled: boolean; active: boolean; progress: string;
}) {
  const [prepared,setPrepared]=useState<PreparedCodedHorror|null>(null);
  const [output,setOutput]=useState(''); const [error,setError]=useState(''); const [info,setInfo]=useState('');
  const [source,setSource]=useState<{script:StudioWork['script'];voiceover:StudioWork['voiceover'];duration:number}|null>(null);
  const stale=!!prepared && (!source || source.script !== work.script || source.voiceover !== work.voiceover || source.duration !== work.durationMinutes);
  const [position,setPosition]=useState(0); const [playing,setPlaying]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null), abort=useRef<AbortController|null>(null), outputRef=useRef('');
  useEffect(()=>()=>{abort.current?.abort();if(outputRef.current) URL.revokeObjectURL(outputRef.current);},[]);
  useEffect(()=>{
    if(!prepared)return;
    const ctx=canvas.current?.getContext('2d');if(ctx)renderFrame(ctx,prepared.project,position,null,null,{width:960,height:540});
  },[prepared,position]);
  useEffect(()=>{
    if(!prepared || !playing)return;
    let frame=0;const from=performance.now(),initial=position;
    const tick=(now:number)=>{const next=initial+(now-from)/1000;if(next>=prepared.duration){setPosition(0);setPlaying(false);return;}setPosition(next);frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
    // Start a new playback clock only on explicit play/pause, not every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[prepared,playing]);
  const wrap=(task:(signal:AbortSignal,progress:(message:string)=>void)=>Promise<void>)=>{
    setError('');setInfo('');
    void runTask('coded-horror',async report=>{const c=new AbortController();abort.current=c;try{await task(c.signal,report);}finally{if(abort.current===c)abort.current=null;}}).catch(e=>{
      if(e instanceof DOMException && e.name==='AbortError')setInfo('To‘xtatildi; saqlangan ishlar o‘zgarmadi.');else setError(e instanceof Error?e.message:'Kodli animatsiya tayyorlanmadi.');
    });
  };
  const prepare=()=>{
    if(!work.script || !work.voiceover)return;
    if(prepared && !window.confirm('Yangi sinov rejasi tayyorlansa, oynadagi hozirgi reja almashtiriladi. Saqlangan loyiha va mavjud MP4 o‘zgarmaydi. Davom etilsinmi?'))return;
    if(!window.confirm(mode==='server'?'Qahramonlarni rejalash uchun hikoya nomi va ssenariyning bir qismi Server AI xizmatiga yuboriladi (zaxira xizmatlar, jumladan Pollinations, ishlatilishi mumkin). Limit yoki xarajat bo‘lishi mumkin. Flow’ga rasm so‘rovi yuborilmaydi. Davom etilsinmi?':'Qahramonlar WebLLM orqali rejalashtiriladi; mos WebGPU va yuklangan model talab qilinadi. Flow’ga rasm so‘rovi yuborilmaydi. Davom etilsinmi?'))return;
    wrap(async(signal,report)=>{
      const result=await prepareCodedHorror(work,createHorrorTextAI(mode,report),signal,report,fetch,seconds => window.confirm(`Ovoz tanlangan davomiylikdan ${seconds.toFixed(1)} soniya qisqa. Oxirida ovozsiz takroriy tasvir bo‘ladi. Ovoz kesilmaydi va o‘zgartirilmaydi. Davom etilsinmi?`));
      if(signal.aborted)throw new DOMException('Bekor qilindi','AbortError');
      setSource({script:work.script,voiceover:work.voiceover,duration:work.durationMinutes});setPrepared(result);setPosition(0);setPlaying(false);
      setInfo(`Sinov rejasi tayyor: ${result.project.shots.length} ta harakatli kadr, ${result.duration.toFixed(1)} soniya. Audio va saqlangan rasmlar o‘zgarmadi.`);
    });
  };
  const exportVideo=()=>{
    if(!prepared || stale)return;
    if(!window.confirm(`Brauzerda ${prepared.duration.toFixed(0)} soniyali kodli sinov MP4 yaratiladi. Bu sekin va ko‘p xotira talab qilishi mumkin. Flow ishlatilmaydi.${output ? ' Tayyor bo‘lsa, oynadagi oldingi MP4 havolasi almashtiriladi; kerak bo‘lsa avval yuklab oling.' : ''} Davom etilsinmi?`))return;
    setPlaying(false);
    wrap(async(signal,report)=>{
      const {exportHorrorMp4}=await import('@/lib/horror2d/export');
      const blob=await exportHorrorMp4(prepared.project,prepared.audio,null,p=>report(p.message),signal);
      if(signal.aborted)throw new DOMException('Bekor qilindi','AbortError');
      const next=URL.createObjectURL(blob),old=outputRef.current;outputRef.current=next;setOutput(next);if(old)URL.revokeObjectURL(old);
      setInfo('Sinov MP4 tayyor. Sahifani yangilashdan oldin yuklab oling.');
    });
  };
  return <section className="space-y-3 rounded-2xl border border-yellow-400/30 bg-[#111118] p-4 sm:p-6" aria-label="Kodli Horror animatsiya">
    <div><p className="text-xs font-bold text-yellow-400">KODLI HORROR · FLOW’SIZ</p><h2 className="mt-1 text-lg font-bold text-white">Animatsiya sinovi</h2></div>
    <p className="text-sm text-amber-200">Bu tajriba — so‘ralgan namunaga teng tayyor film emas: qahramonlar va 21 turdagi joylar kod bilan chiziladi; joy davomiyligi, rakurs, eshik, ob-havo va boshqa harakatlar gap mazmuniga qarab rejalashtiriladi. Aniqlik va lab sinxroni hali taxminiy. Effektlar avtomatik, taxminiy qo‘shiladi.</p>
    <p className="text-xs text-gray-300">Shu ishning ssenariysi va barcha ovoz qismlari ishlatiladi. 1–20 daqiqa; ovoz tanlangan davomiylikdan uzun bo‘lmasligi kerak. Qisqa ovozdan keyin takroriy tasvir va sukunat bo‘ladi; 5 soniyadan uzun sukunat uchun alohida rozilik so‘raladi. Ovoz kesilmaydi. Video brauzerda yaratiladi, 1080p render uzoq vaqt va katta xotira talab qiladi; WebCodecs ishlashi kerak.</p>
    {work.flowStarted && !work.image && <p className="text-xs text-amber-300">Avvalgi Flow ishi mustaqil davom etayotgan bo‘lishi mumkin. Bu tugma uni to‘xtatmaydi; Flow Bridge holatini alohida tekshiring. Saqlangan rasmlar o‘chirilmaydi.</p>}
    <label className="block text-xs text-gray-300">Qahramonlar uchun AI<select className="mt-1 block rounded border border-white/20 bg-black p-2 text-white" value={mode} disabled={disabled} onChange={e=>onModeChange(e.target.value as HorrorAiMode)}><option value="server">Server AI</option><option value="local">WebLLM — brauzerda (WebGPU kerak)</option></select></label>
    <button type="button" className="btn btn-primary" disabled={disabled || !work.script || !work.voiceover} onClick={prepare}>Kodli animatsiya rejasini tayyorlash</button>
    {(!work.script || !work.voiceover) && <p className="text-xs text-gray-400">Avval shu ishning ssenariy va ovoz qismlarini tayyorlang.</p>}
    {stale && <p role="alert" className="text-amber-200 text-sm">Ssenariy, ovoz yoki davomiylik o‘zgargan: eski sinov rejasini qayta tayyorlang. Oldingi yuklab olish havolasi saqlanadi.</p>}
    {prepared && <div className="space-y-2"><canvas ref={canvas} width={960} height={540} className="aspect-video w-full rounded bg-black" aria-label="Kodli animatsiya ko‘rinishi"/>
      <label className="block text-xs text-gray-300">Kadrni ko‘rish: {position.toFixed(1)} / {prepared.duration.toFixed(1)} soniya<input className="w-full" type="range" min="0" max={prepared.duration} step="0.05" value={position} disabled={disabled} onChange={e=>{setPlaying(false);setPosition(Number(e.target.value));}}/></label>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-secondary" disabled={disabled} onClick={()=>setPlaying(p=>!p)}>{playing?'Ko‘rinishni to‘xtatish':'Harakatni ko‘rish'}</button><button type="button" className="btn btn-primary" disabled={disabled || stale} onClick={exportVideo}>Kodli sinov MP4 yaratish</button></div>
      <p className="text-xs text-gray-400">Ko‘rinish ovozsiz. MP4’da asl ovoz nusxasi va taxminiy sintez effektlari bo‘ladi. Manba fayllar o‘zgarmaydi.</p>
    </div>}
    {active && <div role="status" className="space-y-2 text-sm text-yellow-200"><p>{progress}</p><button type="button" className="btn btn-secondary" onClick={()=>abort.current?.abort()}>To‘xtatish</button><p className="text-xs">Allaqachon yuborilgan AI so‘rovi xizmatda davom etishi mumkin.</p></div>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}{info && <p role="status" className="text-sm text-emerald-300">{info}</p>}
    {output && <div className="space-y-2"><video controls src={output} className="w-full"/><a className="btn btn-secondary" href={output} download="horror-kodli-sinov.mp4">Sinov MP4 ni yuklab olish</a></div>}
  </section>;
}

