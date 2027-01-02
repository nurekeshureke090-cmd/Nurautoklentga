'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Play, Swords } from 'lucide-react';

const chapters: [number,string][] = [
  [0,'Qamal'], [68,'Alesia'], [118,'Ichki devor'], [178,'Tashqi devor'],
  [220,'Yordam kuchlari'], [276,'Yuliy Sezar'], [321,'Shimoliy yonbag‘ir'], [360,'Taxta ustidagi jang'],
  [400,'Ko‘cha jangi'], [432,'Zaxira qo‘shin'], [474,'Otliqlar'], [516,'Qanotdan hujum'],
  [561,'Qarshi zarba'], [604,'Chekinish'], [641,'Qamal yakuni'], [675,'Taslim bo‘lish'],
];
const sources = {1080:'/battles/alesia-1080.mp4?v=blender8',720:'/battles/alesia.mp4?v=blender8',480:'/battles/alesia-480.mp4?v=blender8'};

import Interactive from './Interactive';

export default function Battles(){
  const [interactive, setInteractive] = useState(false);
  return <>
    <nav aria-label="Ko‘rish usuli" className="mx-auto flex max-w-6xl gap-2 px-4 pt-5">
      {['Blender · film va eksport','Three.js · 3D eskiz'].map((label,i)=>
        <button key={label} aria-pressed={interactive===(i===1)} onClick={()=>setInteractive(i===1)}
          className="rounded-xl border border-slate-500/40 px-4 py-2 text-sm font-medium aria-pressed:bg-amber-400 aria-pressed:text-black">{label}</button>)}
    </nav>
    {interactive ? <Interactive/> : <Film/>}
  </>;
}

function Film(){
  const player = useRef<HTMLVideoElement>(null);
  const [active,setActive] = useState(0);
  const [failed,setFailed] = useState(false);
  const [quality,setQuality] = useState<1080|720|480>(1080);
  const [progress,setProgress] = useState<number|null>(null);
  const [error,setError] = useState(false);
  const [file,setFile] = useState('');
  const abort = useRef<AbortController|null>(null);
  useEffect(()=>()=>{abort.current?.abort();},[]);
  useEffect(()=>()=>{if(file) URL.revokeObjectURL(file);},[file]);
  const filename='Alesia_V8_'+quality+'p.mp4';
  async function prepare(){
    if(abort.current) return;
    const ac=new AbortController();
    abort.current=ac;
    setError(false);
    setProgress(0);
    try{
      const res=await fetch(sources[quality],{signal:ac.signal});
      if(!res.ok || !res.body || !res.headers.get('content-type')?.includes('video/mp4')) throw Error();
      const total=Number(res.headers.get('content-length'));
      const reader=res.body.getReader();
      const chunks:BlobPart[]=[];
      let bytes=0;
      while(true){
        const part=await reader.read();
        if(part.done) break;
        chunks.push(new Uint8Array(part.value));
        bytes+=part.value.length;
        if(total) setProgress(Math.min(99,Math.floor(100*bytes/total)));
      }
      if((total && bytes!==total) || bytes<1000000) throw Error();
      const blob=new Blob(chunks,{type:'video/mp4'});
      if(await blob.slice(4,8).text()!=='ftyp') throw Error();
      if(!ac.signal.aborted) setFile(URL.createObjectURL(blob));
    } catch {
      if(!ac.signal.aborted) setError(true);
    } finally {
      abort.current=null;
      setProgress(null);
    }
  }
  return <main className="mx-auto max-w-6xl space-y-5 py-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-amber-500"><Swords size={18}/>3D Historical Battles</div>
        <h1 className="mt-2 text-3xl font-bold">Alesia qamali</h1>
        <p className="mt-1 text-sm opacity-75">Galliya · miloddan avvalgi 52-yil · Blender Cycles · V8</p>
      </div>
      <span className="text-sm opacity-75">01:00 · 24 fps · 1 440 asl kadr · Inglizcha diktor va jang ovozlari</span>
    </header>
    <div className="overflow-hidden rounded-2xl border border-slate-500/30 bg-black">
      <video ref={player} className="aspect-video w-full" playsInline controls preload="metadata" poster="/battles/alesia.jpg?v=blender8" src={sources[quality]}
        onError={()=>setFailed(true)} onLoadedMetadata={()=>setFailed(false)}
        onTimeUpdate={e=>{const t=e.currentTarget.currentTime;setActive(Math.max(0,chapters.filter(([f])=>f<=t*12).length-1));}}/>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-4 py-3 text-white">
        <div className="flex items-center gap-2"><Play className="text-amber-400" size={16}/>{chapters[active]?.[1] ?? 'Alesia'}</div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="MP4 sifati" disabled={progress!==null} className="rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm" value={quality}
            onChange={e=>{setFile('');setError(false);setQuality(e.target.value==='480'?480:e.target.value==='720'?720:1080);setActive(0);}}>
            <option value={1080}>1080p Full HD</option><option value={720}>720p HD</option><option value={480}>480p · kichik fayl</option>
          </select>
          {file?<a className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black" href={file} download={filename}><Download size={17}/> MP4 yuklab olish</a>:
          <button className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black" onClick={()=>progress===null?void prepare():abort.current?.abort()}>
            {progress===null?'MP4 eksport qilish':progress+'% · Bekor qilish'}
          </button>}
        </div>
      </div>
    </div>
    <div className="flex flex-wrap justify-between gap-2 text-sm">
      <span aria-live="polite">{error?'Eksport uzildi. Qayta urining yoki bevosita yuklab oling.':file?'MP4 tayyor. Yuklab olish tugmasini bosing.':'Video serverda tayyorlangan. Sifatni tanlang va eksport qiling.'}</span>
      <a href={sources[quality]} download={filename} className="underline">Bevosita yuklab olish</a>
    </div>
    {failed && <p role="alert">Video ochilmadi. <button className="underline" onClick={()=>player.current?.load()}>Qayta urinish</button></p>}
    <section><h2 className="mb-3 font-semibold">Sahnalar</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {chapters.map(([f,chapter],i)=><button key={chapter} aria-pressed={i===active}
          onClick={()=>{const v=player.current;if(v){v.currentTime=f/12;void v.play().catch(()=>{});}}}
          className={'rounded-lg border p-3 text-left text-sm '+(i===active?'border-amber-500 bg-amber-500/15':'border-slate-500/30 hover:border-amber-500')}>
          <span className="mr-2 font-mono text-xs text-amber-500">0:{String(Math.floor(f/12)).padStart(2,'0')}</span>{chapter}</button>)}
      </div>
    </section>
    <p className="text-sm opacity-70">Manba — Yuliy Sezar, Galliya urushi, VII kitob, 68–89. Ko‘cha va ko‘prik sahnalari badiiy talqin. Relyef, masofa va jangchilar soni shartli.</p>
    <p className="text-xs opacity-70">Yuz modeli · Infinite, Lee Perry-Smith · <a className="underline" href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a> · <a className="underline" href="https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/LeePerrySmith">Three.js</a> · Alesia uchun shakli, sochi va animatsiyasi moslashtirildi.</p>
  </main>;
}

