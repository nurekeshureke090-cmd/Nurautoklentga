'use client';

import { useRef, useState } from 'react';
import { Download, Swords } from 'lucide-react';

const chapters = ['Qamal','Tepalik','Ichki devor','Tashqi devor','Yordam kuchlari','Ikki front','Shimoliy yonbag‘ir','Zaxira qo‘shin','Otliqlar','Orqadan zarba','Chekinish','Taslim bo‘lish'];

export default function Battles(){
  const video = useRef<HTMLVideoElement>(null);
  const [active,setActive] = useState(0);
  const [failed,setFailed] = useState(false);
  return <main className="mx-auto max-w-6xl space-y-5 py-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-amber-500"><Swords size={18}/>3D Historical Battles</div>
        <h1 className="mt-2 text-3xl font-bold">Alesia qamali</h1>
        <p className="mt-1 text-sm opacity-75">Galliya · miloddan avvalgi 52-yil · 3D taktik rekonstruksiya</p>
      </div>
      {!failed && <a href="/battles/alesia.mp4" download="Alesia-52BC.mp4" className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-semibold text-black"><Download size={18}/> MP4 yuklab olish</a>}
    </div>
    <video ref={video} className="aspect-video w-full rounded-2xl bg-black" playsInline controls preload="metadata" poster="/battles/alesia.jpg" src="/battles/alesia.mp4"
      onError={()=>setFailed(true)} onLoadedMetadata={()=>setFailed(false)}
      onTimeUpdate={e=>setActive(Math.min(11,Math.floor(e.currentTarget.currentTime/5)))}/>
    {failed && <p role="alert">Videoni ochib bo‘lmadi. <button className="underline" onClick={()=>video.current?.load()}>Qayta urinish</button></p>}
    <div className="flex flex-wrap justify-between gap-2 text-sm opacity-80"><span>Bulutda tayyorlangan · 01:00 · 720p · 24 fps</span><span>Inglizcha matn · instrumental musiqa</span></div>
    <section><h2 className="mb-3 font-semibold">Sahnalar</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {chapters.map((chapter,i)=><button key={chapter} aria-pressed={i===active}
          onClick={()=>{const v=video.current;if(v){v.currentTime=i*5;void v.play().catch(()=>{});}}}
          className={'rounded-lg border p-3 text-left text-sm '+(i===active?'border-amber-500 bg-amber-500/15':'border-slate-500/30 hover:border-amber-500')}>
          <span className="mr-2 font-mono text-xs text-amber-500">0:{String(i*5).padStart(2,'0')}</span>{chapter}</button>)}
      </div>
    </section>
    <p className="text-sm opacity-70">Manba — Yuliy Sezar, Galliya urushi, VII kitob, 68–89. Relyef, masofa va jangchilar soni shartli.</p>
  </main>;
}
