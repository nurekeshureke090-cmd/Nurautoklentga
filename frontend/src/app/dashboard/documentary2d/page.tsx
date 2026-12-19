'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import DocumentaryAuto from '@/components/studio/DocumentaryAuto';
import { beatAt, drawFrame, historyTitle, planBeats, type Beat, type DocumentaryMode, type Pace, type SceneKind } from '@/lib/documentary2d/engine';
import { exportDocumentary } from '@/lib/documentary2d/export';

export default function Documentary2D() {
  const [script,setScript]=useState(''); const [pace,setPace]=useState<Pace>('fast');
  const [mode,setMode]=useState<DocumentaryMode>('general'); const [topic,setTopic]=useState('');
  const title=mode === 'history' ? historyTitle(topic) : '';
  const [audio,setAudio]=useState<AudioBuffer|null>(null); const [audioUrl,setAudioUrl]=useState('');
  const [beats,setBeats]=useState<Beat[]>([]); const [time,setTime]=useState(0); const [output,setOutput]=useState('');
  const [busy,setBusy]=useState(false); const [progress,setProgress]=useState(0); const [error,setError]=useState('');
  const [approved,setApproved]=useState(false); const [hook,setHook]=useState<Blob|null>(null); const [hookUrl,setHookUrl]=useState('');
  useEffect(()=>{if(!hook){setHookUrl('');return;}const url=URL.createObjectURL(hook);setHookUrl(url);return()=>URL.revokeObjectURL(url);},[hook]);
  const player=useRef<HTMLAudioElement>(null); const canvas=useRef<HTMLCanvasElement>(null); const abort=useRef<AbortController|null>(null); const version=useRef(0);
  useEffect(()=>()=>{if(audioUrl) URL.revokeObjectURL(audioUrl);},[audioUrl]);
  useEffect(()=>()=>{if(output) URL.revokeObjectURL(output);},[output]);
  useEffect(()=>()=>{version.current++;abort.current?.abort();},[]);
  useEffect(()=>{const ctx=canvas.current?.getContext('2d');if(ctx && beats.length) drawFrame(ctx,beats,time,1280,720,title);},[beats,time,title]);
  useEffect(()=>{let id=0; const tick=()=>{const a=player.current;if(a && !a.paused){setTime(a.currentTime);id=requestAnimationFrame(tick);}}; const a=player.current;if(!a)return; const start=()=>{cancelAnimationFrame(id);id=requestAnimationFrame(tick);};a.addEventListener('play',start);return()=>{a.removeEventListener('play',start);cancelAnimationFrame(id);};},[audioUrl]);
  const invalidate=()=>{setBeats([]);setApproved(false);setOutput('');setTime(0);};
  const upload=async(file?:File)=>{
    if(!file)return; setHook(null); const current=++version.current; setError(''); setAudio(null);setAudioUrl('');invalidate();
    if(file.size>50*1024*1024){setError('Ovoz fayli 50 MB dan katta bo‘lmasin.');return;}
    const ac=new AudioContext();
    try {const decoded=await ac.decodeAudioData(await file.arrayBuffer());if(current!==version.current)return;if(decoded.duration<=0 || decoded.duration>300)throw new Error('Ovoz 5 daqiqadan oshmasligi va bo‘sh bo‘lmasligi kerak.');setAudio(decoded);setAudioUrl(URL.createObjectURL(file));}
    catch(e){if(current===version.current)setError(e instanceof Error?e.message:'Ovoz ochilmadi.');}finally{void ac.close();}
  };
  const plan=()=>{try {if(!audio)throw new Error('Avval ovoz faylini yuklang.');const b=planBeats(script,audio.duration,pace,mode);setBeats(b);setApproved(false);setOutput('');setError('');setTime(0);}catch(e){setError(e instanceof Error?e.message:'Reja tuzilmadi.');}};
  const render=async()=>{if(!audio || !approved || busy)return;const controller=new AbortController();abort.current=controller;setBusy(true);setError('');setProgress(0);setOutput('');
    try {const blob=await exportDocumentary(beats,audio,setProgress,controller.signal,title,hook ?? undefined);setOutput(URL.createObjectURL(blob));}
    catch(e){setError(e instanceof Error ? e.message : 'Eksport tugamadi.');}finally{abort.current=null;setBusy(false);}
  };
  const current=beatAt(beats,time);
  return <main className="mx-auto max-w-5xl space-y-5 p-4 text-white sm:p-8">
    <Link href="/dashboard/studio" className="text-sm text-yellow-300 underline">← Yagona ish joyi</Link>
    <h1 className="text-2xl font-bold">2D Documentary · kodli animatsiya sinovi</h1>
    <p className="text-sm text-gray-300">Bu alohida tajriba: rasm generatsiyasi yoki slayd-shou emas, sahnalar va personaj har kadrda kod bilan chiziladi. Eski loyihalar o‘zgarmaydi.</p>
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">Dastlabki versiya: umumiy va tarixiy sahna shablonlari hamda 1 ta personaj mavjud. Kadrlar ssenariy mazmunini tushunib chizilmaydi; vaqt ovoz uzunligiga qarab taxmin qilinadi, so‘zma-so‘z sinxron emas. Fayldagi to‘liq ssenariy tadqiqoti, personajlar varag‘i, so‘z va lab sinxroni, 3D sahnalar va barcha effektlar hali yo‘q. Faktlarni o‘zingiz tekshiring. Avtomatik tayyorlangan ssenariy, ovoz qismlari va hook shu brauzerda alohida saqlanadi; kadr rejasi va MP4 saqlanmaydi.</div>
    <section className="space-y-3 rounded-xl border border-white/10 p-4"><h2 className="font-semibold">Yo‘nalish</h2>
      <label className="block text-sm">Video turi <select className="ml-2 rounded bg-gray-800 p-2" value={mode} disabled={busy} onChange={e=>{const next=e.target.value as DocumentaryMode;if(next!==mode && beats.length && !window.confirm('Yo‘nalishni o‘zgartirish kadr rejasini tozalaydi. Matn va ovoz qoladi. Davom etilsinmi?'))return;setMode(next);setHook(null);invalidate();}}><option value="general">Umumiy 2D hujjatli</option><option value="history">Tarix · The History of</option></select></label>
      {mode === 'history' && <div className="space-y-2"><label className="block text-sm">Mamlakat, shahar yoki sivilizatsiya <input className="mt-1 block w-full rounded bg-black/40 p-2" maxLength={80} value={topic} disabled={busy} placeholder="Japan, Rome, Korea..." onChange={e=>{setTopic(e.target.value);setHook(null);setOutput('');setApproved(false);}} /></label><p className="text-sm text-yellow-200">{title || 'The History of …'}</p><p className="text-xs text-gray-400">Sarlavha boshlanishda ko‘rinadi. Tarixiy sahnalar umumiy chizmalar — tanlangan mamlakat, davr yoki xaritaning aniq tasviri emas. Ssenariy va ovozni avtomatik yaratish yoki qo‘lda kiritish mumkin.</p></div>}
    </section>
    <DocumentaryAuto history={mode==='history'} initialTopic={topic} onReady={async (nextScript,audioBlob,nextTopic,nextHook)=>{
      const ac=new AudioContext();let decoded:AudioBuffer;try{decoded=await ac.decodeAudioData(await audioBlob.arrayBuffer());}finally{void ac.close();}
      if(decoded.duration<=0 || decoded.duration>300)throw new Error('Tayyor ovoz 5 daqiqadan oshmasligi kerak.');
      invalidate();setScript(nextScript);setAudio(decoded);setAudioUrl(URL.createObjectURL(audioBlob));setHook(nextHook ?? null);if(mode==='history')setTopic(nextTopic);
    }}/>
    {hookUrl && <section className="space-y-2 rounded-xl border border-white/10 p-4"><h2 className="font-semibold">Pavo hook</h2><video controls muted src={hookUrl} className="max-h-72 w-full rounded"/><p className="text-xs text-gray-400">Eksportda bu klip boshiga qo‘yiladi, o‘z audiosi ishlatilmaydi; to‘liq diktor ovozi alohida eshitiladi.</p></section>}
    <section className="space-y-3 rounded-xl border border-white/10 p-4"><h2 className="font-semibold">1 · Tasdiqlangan matn va ovoz</h2>
      <textarea className="min-h-32 w-full rounded bg-black/40 p-3 text-sm" value={script} disabled={busy} onChange={e=>{setScript(e.target.value);setHook(null);invalidate();}} placeholder="Ovozga mos ssenariyni shu yerga kiriting" />
      <label className="block text-sm">Ovoz fayli (MP3, WAV, M4A; 5 daqiqagacha)<input className="mt-2 block" type="file" accept="audio/*,.m4a" disabled={busy} onChange={e=>void upload(e.target.files?.[0])}/></label>
      {audio && <p className="text-sm text-gray-300">Ovoz: {audio.duration.toFixed(1)} soniya</p>}
      <label className="block text-sm">Sur’at <select className="ml-2 rounded bg-gray-800 p-2" value={pace} disabled={busy} onChange={e=>{setPace(e.target.value as Pace);invalidate();}}><option value="fast">Tez</option><option value="standard">Standart</option><option value="calm">Sokin</option></select></label>
      <button className="btn btn-primary" disabled={busy || !audio || !script.trim()} onClick={plan}>Kadr rejasini tuzish</button>
    </section>
    {beats.length>0 && <section className="space-y-3 rounded-xl border border-white/10 p-4"><h2 className="font-semibold">2 · Kadrlarni ko‘rib chiqing</h2>
      <canvas ref={canvas} width={1280} height={720} className="aspect-video w-full rounded bg-black" aria-label="Animatsiya ko‘rinishi"/>
      {audioUrl && <audio ref={player} className="w-full" src={audioUrl} controls onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onSeeked={e=>setTime(e.currentTarget.currentTime)} />}
      <p className="text-xs text-gray-400">{current?.start.toFixed(1)}–{current?.end.toFixed(1)} s · taxminiy matn: {current?.text}</p>
      <details><summary className="cursor-pointer text-sm text-yellow-300">{beats.length} ta kadrni va sahnani ko‘rish</summary><div className="max-h-80 space-y-2 overflow-auto pt-3">{beats.map((b,i)=><div key={i} className="flex flex-wrap items-center gap-2 text-xs text-gray-300"><span>{b.start.toFixed(1)}–{b.end.toFixed(1)} s</span><select className="rounded bg-gray-800 p-1" disabled={busy} value={b.scene} onChange={e=>{setBeats(prev=>prev.map((x,n)=>n===i?{...x,scene:e.target.value as SceneKind}:x));setApproved(false);setOutput('');}}><option value="room">Xona</option><option value="city">Shahar</option><option value="map">Xarita</option><option value="ancient_city">Qadimiy shahar (umumiy)</option><option value="history_map">Tarixiy xarita (ramziy)</option><option value="palace">Saroy (umumiy)</option></select><span>{b.text}</span></div>)}</div></details>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/>Taxminiy kadr rejasini ko‘rdim va eksportga roziman</label>
      <button className="btn btn-primary" disabled={!approved || busy} onClick={()=>void render()}>MP4 yaratish · 1080p / 30 fps</button>{busy && <button className="btn btn-secondary ml-2" onClick={()=>abort.current?.abort()}>Bekor qilish</button>}
      {busy && <p role="status" className="text-sm">Brauzerda ishlanmoqda: {Math.round(progress*100)}%. Uzoq video ko‘p vaqt va xotira talab qiladi.</p>}
      {output && <div className="space-y-2"><video src={output} controls className="w-full"/><a className="text-yellow-300 underline" href={output} download="2d-documentary.mp4">MP4 ni yuklab olish</a></div>}
    </section>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </main>;
}
