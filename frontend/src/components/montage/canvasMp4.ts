'use client';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec } from 'mediabunny';
import { HistoryMap } from '@/components/docu/history-map';
import type { ExportInput } from './useMp4Export';
import type { MontageFrameItem } from './RemotionPreview';

const clamp = (n:number) => Math.max(0, Math.min(1,n));
const abort = (signal:AbortSignal) => { if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError'); };
function image(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{const el=new Image(); const timer=setTimeout(()=>reject(new Error('Rasm yuklanishi tugamadi.')),30000);el.onload=()=>{clearTimeout(timer);resolve(el)};el.onerror=()=>{clearTimeout(timer);reject(new Error('Rasmni ochib bo‘lmadi.'))};if(/^https?:/i.test(src))el.crossOrigin='anonymous';el.src=src;});
}
function cover(ctx:CanvasRenderingContext2D, im:HTMLImageElement|HTMLVideoElement, x:number,y:number,w:number,h:number,zoom=1,pan=0){
  const sw=im instanceof HTMLVideoElement?im.videoWidth:im.naturalWidth,sh=im instanceof HTMLVideoElement?im.videoHeight:im.naturalHeight;
  const scale=Math.max(w/sw,h/sh)*zoom,dw=sw*scale,dh=sh*scale;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(im,x+(w-dw)/2+pan,y+(h-dh)/2,dw,dh);ctx.restore();
}
function plate(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,center=false){
  ctx.save();ctx.font='bold '+size+'px Georgia, serif';ctx.textAlign=center?'center':'left';const tw=ctx.measureText(text).width;ctx.fillStyle='rgba(15,18,19,.84)';ctx.fillRect(center?x-tw/2-10:x-10,y-size-8,tw+20,size+18);ctx.fillStyle='#f7e9cd';ctx.fillText(text,x,y);ctx.restore();
}
async function loadVideo(src:string):Promise<HTMLVideoElement>{
  const v=document.createElement('video');v.muted=true;v.preload='auto';if(/^https?:/i.test(src))v.crossOrigin='anonymous';
  await new Promise<void>((resolve,reject)=>{let timer=setTimeout(()=>reject(new Error('Klip yuklanishi tugamadi.')),30000);v.onloadeddata=()=>{clearTimeout(timer);resolve()};v.onerror=()=>{clearTimeout(timer);reject(new Error('Klipni ochib bo‘lmadi.'))};v.src=src;v.load()});return v;
}
async function seek(v:HTMLVideoElement,time:number){
  const to=Math.max(0,Math.min(v.duration-.001,time));if(Math.abs(v.currentTime-to)<.001)return;
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Klip kadrini olishda xato.')),15000);v.onseeked=()=>{clearTimeout(timer);resolve()};v.currentTime=to;});
}

/** GPU-independent, frame-accurate 2D alternative. Uses the original history SVG
 * maps and transparent portrait assets, not a pre-rendered or silent substitute. */
export async function renderCanvasMp4(input:ExportInput,width:number,height:number,fps:number,totalFrames:number,signal:AbortSignal,progress:(n:number,msg:string)=>void):Promise<Blob>{
  const format=new Mp4OutputFormat();
  const bitrate=totalFrames/fps>180?2_400_000:3_000_000;
  const videoCodec=await getFirstEncodableVideoCodec(['avc','vp9','av1'],{width,height,bitrate});
  if(!videoCodec)throw new Error('WebGLsiz rejimda ham MP4 video kodeki mavjud emas.');
  const tracks=[...(input.audioTracks??[]).map(t=>({...t,volume:1})),...(input.sfxTracks??[])];
  const audioCodec=tracks.length?await getFirstEncodableAudioCodec(['aac','opus'],{numberOfChannels:2,sampleRate:48000,bitrate:128000}):null;
  if(tracks.length&&!audioCodec)throw new Error('MP4 ovoz kodeki mavjud emas. Ovozsiz eksport qilinmadi.');
  abort(signal);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{alpha:false});if(!context)throw new Error('Canvas 2D mavjud emas.');
  const ctx:CanvasRenderingContext2D=context;
  const target=new BufferTarget(),output=new Output({format,target});
  const video=new CanvasSource(canvas,{codec:videoCodec,bitrate});output.addVideoTrack(video,{frameRate:fps});
  const audio=audioCodec?new AudioBufferSource({codec:audioCodec,bitrate:128000}):null;if(audio)output.addAudioTrack(audio);
  const mapHost=document.createElement('div'),mapRoot=createRoot(mapHost);
  let mapImg:HTMLImageElement|null=null,mapKey='';
  const images=new Map<string,HTMLImageElement>(),videos=new Map<string,HTMLVideoElement>();
  async function getImage(src:string){let im=images.get(src);if(!im){im=await image(src);images.set(src,im);if(images.size>18)images.delete(images.keys().next().value!);}return im;}
  const frames=[...input.frames].sort((a,b)=>a.startSec-b.startSec);
  const duration=totalFrames/fps;
  async function draw(f:MontageFrameItem,t:number){
    const w=width,h=height,p=clamp(t/Math.max(f.durationSec,.001)),scale=w/1280;
    ctx.fillStyle='#171b1e';ctx.fillRect(0,0,w,h);
    if(f.historyMapPhase&&f.historyTheme){
      const key=f.num+':'+Math.round(p*f.durationSec*12);
      if(mapKey!==key||!mapImg){
        flushSync(()=>mapRoot.render(createElement(HistoryMap,{phase:f.historyMapPhase!,theme:f.historyTheme!,t:p})));
        const svg=mapHost.querySelector('svg');if(!svg)throw new Error('Tarixiy xarita yaratilmagan.');
        svg.setAttribute('width',String(w));svg.setAttribute('height',String(h));svg.style.width=w+'px';svg.style.height=h+'px';
        const markup=new XMLSerializer().serializeToString(svg);
        const url=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml;charset=utf-8'}));
        try{mapImg=await image(url);mapKey=key;}finally{URL.revokeObjectURL(url);}
      }
      ctx.drawImage(mapImg,0,0,w,h);
    }else if(f.portraitBackground&&f.portraitLayers?.length){
      ctx.filter='brightness(.48) saturate(.85)';cover(ctx,await getImage(f.portraitBackground),0,0,w,h,1.07+.06*p,Math.sin(t*.32)*w*.014);ctx.filter='none';
    }else if(f.src&&!f.historyPortraitBackdrop){
      const isVideo=f.src.startsWith('data:video/')||f.src.includes('/storage/videos/');
      if(isVideo){let v=videos.get(f.src);if(!v){v=await loadVideo(f.src);videos.set(f.src,v);}await seek(v,t*(f.playbackRate??1));cover(ctx,v,0,0,w,h);}
      else{ctx.filter=f.look==='archival-film'?'saturate(.92) contrast(1.08)':'none';cover(ctx,await getImage(f.src),0,0,w,h,1.04+.13*(p*p*(3-2*p)),(f.num%2?1:-1)*Math.sin(p*Math.PI)*w*.025);ctx.filter='none';}
    }else{const bg=ctx.createRadialGradient(w/2,h*.35,0,w/2,h*.4,w*.65);bg.addColorStop(0,'#77766a');bg.addColorStop(1,'#151b20');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);}
    if(f.look){const grad=ctx.createRadialGradient(w/2,h/2,h*.24,w/2,h/2,w*.62);grad.addColorStop(0,'transparent');grad.addColorStop(1,'rgba(0,0,0,.59)');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
      if(f.look==='archival-film'){ctx.fillStyle='rgba(244,230,192,.12)';for(let i=0;i<22;i++){const n=Math.floor(t*fps)*31+i*271;ctx.fillRect((n*71)%w,(n*193)%h,1.3*scale,1.3*scale);}}}
    if(f.mapOverlay&&!f.historyMapPhase){const m=f.mapOverlay;const b=m.bounds;const coords=b&&m.coordinates?.length&&b.east>b.west&&b.north>b.south?m.coordinates.map(([lon,lat])=>[(lon-b.west)/(b.east-b.west)*w,(b.north-lat)/(b.north-b.south)*h]):null;
      const pts=coords&&coords.length>=2?coords:[[(m.from?.x??22)*w/100,(m.from?.y??70)*h/100],[(m.to?.x??77)*w/100,(m.to?.y??37)*h/100]];
      const lengths=pts.slice(1).map((a,i)=>Math.hypot(a[0]!-pts[i]![0]!,a[1]!-pts[i]![1]!));let remain=lengths.reduce((a,b)=>a+b,0)*clamp(t/2.4),tip=pts[0]!,angle=0;ctx.strokeStyle='#e5bd57';ctx.lineWidth=4*scale;ctx.beginPath();ctx.moveTo(tip[0]!,tip[1]!);
      for(let i=0;i<lengths.length;i++){const a=pts[i]!,b=pts[i+1]!,r=clamp(remain/Math.max(lengths[i]!,.01));tip=[a[0]!+(b[0]!-a[0]!)*r,a[1]!+(b[1]!-a[1]!)*r];ctx.lineTo(tip[0]!,tip[1]!);angle=Math.atan2(b[1]!-a[1]!,b[0]!-a[0]!);remain-=lengths[i]!;if(remain<=0)break;}ctx.stroke();ctx.save();ctx.translate(tip[0]!,tip[1]!);ctx.rotate(angle);ctx.fillStyle='#e5bd57';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-20*scale,-8*scale);ctx.lineTo(-20*scale,8*scale);ctx.fill();ctx.restore();plate(ctx,m.title,w*.06,h*.09,19*scale);plate(ctx,coords?m.routeLabel:'SCHEMATIC — NOT TO SCALE',w*.5,h*.92,15*scale,true);}
    if(f.portraitLayers?.length)for(const [i,l] of f.portraitLayers.entries()){const im=await getImage(l.src);const enter=clamp((t-(l.delaySec??i*.2))/.5);const boxW=(l.width??32)/100*w,ph=Math.min(h*.84,boxW*im.naturalHeight/im.naturalWidth),pw=ph*im.naturalWidth/im.naturalHeight;const x=(l.x??(5+i*18))/100*w+boxW/2;ctx.save();ctx.globalAlpha=enter;ctx.shadowColor='#0009';ctx.shadowBlur=18*scale;const grow=1+.045*p,drift=Math.sin(t*.72+i)*8*scale,bob=Math.sin(t*1.35+i)*2.5*scale;
      ctx.translate(x+drift,h+(1-enter)*38*scale+bob);ctx.rotate(Math.sin(t*.6+i)*.009);ctx.scale(grow,grow);ctx.drawImage(im,-pw/2,-ph,pw,ph);ctx.restore();if(l.name&&enter>.75)plate(ctx,l.name,x,h*.89,21*scale,true);}
    if(f.card){const cw=w*.42,ch=cw*9/16,x=f.card.side==='right'?w*.52:w*.06,y=h*.23;ctx.fillStyle='#f2eadb';ctx.fillRect(x-5,y-5,cw+10,ch+10);cover(ctx,await getImage(f.card.src),x,y,cw,ch,1+.03*p);}
    if(f.polaroid&&f.src&&!f.src.startsWith('data:video/')){const pw=w*.36,ph=h*.56,x=f.polaroid.side==='left'?w*.08:w*.56,y=h*.21;ctx.fillStyle='#e9e0c9';ctx.fillRect(x-8,y-8,pw+16,ph+38*scale);cover(ctx,await getImage(f.src),x,y,pw,ph);ctx.fillStyle='#272620';ctx.font=14*scale+'px Georgia';ctx.textAlign='left';ctx.fillText(f.polaroid.caption,x,y+ph+23*scale,pw);}
    if(f.label&&!f.historyTheme?.historicalLayers?.length)plate(ctx,f.label,w/2,h*.91,30*scale,true);
    if(f.transition==='ink-flash'&&t<.65){ctx.fillStyle='rgba(178,38,45,'+(Math.sin(t/.65*Math.PI)*.19)+')';ctx.fillRect(0,0,w,h);}
    if(f.historyReconstruction)plate(ctx,'Historical reconstruction',w*.68,h*.08,16*scale);
    if(f.chapterCard&&t<2.8){ctx.save();ctx.globalAlpha=clamp((2.8-t)/.45);ctx.fillStyle='#14181ef2';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#bca76a';ctx.lineWidth=2;ctx.strokeRect(w*.05,h*.08,w*.9,h*.84);ctx.textAlign='center';ctx.fillStyle='#d5bd76';ctx.font=20*scale+'px Georgia';ctx.fillText(f.chapterCard.eyebrow,w/2,h*.38,w*.84);ctx.fillStyle='#f7edda';ctx.font='bold '+52*scale+'px Georgia';ctx.fillText(f.chapterCard.title,w/2,h*.52,w*.85);if(f.chapterCard.date){ctx.font=25*scale+'px Georgia';ctx.fillText(f.chapterCard.date,w/2,h*.64);}ctx.restore();}
    if(input.subtitles!==false&&f.voiceText)plate(ctx,f.voiceText.slice(0,140),w*.055,h*.91,15*scale);
  }
  try{
    if(frames.some(f=>f.stick))throw new Error('2D zaxira rejimi qo‘g‘irchoq animatsiyasini qo‘llamaydi. WebGL bilan eksport qiling.');
    await output.start();
    progress(0,'WebGLsiz 2D MP4: '+videoCodec+(audioCodec?' / '+audioCodec:''));
    let index=0, previous=-1, startTransition=-100;
    const tail=document.createElement('canvas');tail.width=width;tail.height=height;const tailCtx=tail.getContext('2d');
    for(let n=0;n<totalFrames;n++){abort(signal);const t=n/fps;while(index+1<frames.length&&frames[index+1]!.startSec<=t+.5/fps)index++;const f=frames[index]!;
      if(index!==previous){if(previous>=0&&tailCtx){tailCtx.drawImage(canvas,0,0);startTransition=n;} previous=index;}
      await draw(f,Math.max(0,t-f.startSec));
      const blend=clamp(1-(n-startTransition)/(fps*.28));
      if(blend>0&&tailCtx&&f.transition!=='cut'){ctx.save();ctx.globalAlpha=blend;ctx.drawImage(tail,0,0);ctx.restore();}
      await video.add(n/fps,1/fps);if(n%12===0)progress(n/totalFrames*.85,'WebGLsiz 2D MP4: kadrlar kodlanmoqda…');}
    video.close();
    if(audio){
      const rate=48000, chunk=24;
      for(let start=0;start<duration;start+=chunk){abort(signal);const len=Math.min(chunk,duration-start),mix=new OfflineAudioContext(2,Math.ceil(len*rate),rate);
        for(const tr of tracks){const end=tr.startSec+tr.durationSec;if(end<=start||tr.startSec>=start+len)continue;const response=await fetch(tr.src,{signal});if(!response.ok)throw new Error('Ovozni o‘qib bo‘lmadi.');const buffer=await mix.decodeAudioData(await response.arrayBuffer());const offset=Math.max(0,start-tr.startSec),at=Math.max(0,tr.startSec-start),play=Math.min(buffer.duration-offset,end-Math.max(start,tr.startSec),len-at);if(play<=0)continue;const src=mix.createBufferSource(),gain=mix.createGain();src.buffer=buffer;gain.gain.value=tr.volume;src.connect(gain);gain.connect(mix.destination);src.start(at,offset,play);}
        await audio.add(await mix.startRendering());progress(.85+.14*Math.min(1,(start+len)/duration),'Ovoz MP4 ichiga kodlanmoqda…');
      }audio.close();
    }
    abort(signal);await output.finalize();if(!target.buffer?.byteLength)throw new Error('MP4 fayl bo‘sh.');return new Blob([target.buffer],{type:'video/mp4'});
  }catch(e){await output.cancel().catch(()=>{});throw e;}finally{mapRoot.unmount();for(const v of videos.values()){v.removeAttribute('src');v.load();}}
}
