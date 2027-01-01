'use client';
import {drawCodeAnimation,validCode,shotCode,locations,actions,type ShotCode} from './code-animation';
import {AudioBufferSource,CanvasSource,Mp4OutputFormat,Output,StreamTarget,canEncodeAudio} from 'mediabunny';
export type Motion='push'|'pull'|'left'|'right'|'handheld';
export type Weather='rain'|'dust'|'none';
export type ArtShot={id:string;prompt:string;speaking?:boolean;motion:Motion;weather:Weather;focus:[number,number];code?:ShotCode;atlas?:string;tile?:number;animation?:{cols:number;rows:number;frames:number;fps:number;delay:number;loops?:number}};
export type ArtBeat={id:string;text:string;shots:ArtShot[]};
export type Film={title:string;cast:string;beats:ArtBeat[]};
export type Source=HTMLImageElement|HTMLVideoElement;
export type Cut={shot:ArtShot;start:number;end:number;image?:Source;words?:string[];beatStart?:number;beatEnd?:number;levels?:Float32Array};
const motions:Motion[]=['push','pull','left','right','handheld'];
const weathers:Weather[]=['rain','dust','none'];
export const style='Original professional 2D hand-illustrated adult animated horror film. Natural human anatomy and nuanced expression, thin ink outlines, controlled cel shadows, muted slate/ochre colour, believable perspective, cinematic foreground and background, 16:9, no captions, no logos, no photorealism, no geometric stick figures. Consistent character design and clothes.';
export function validateFilm(raw:unknown,minutes:number):Film{
 const r=raw as Partial<Film>|null;
 if(!r||typeof r.title!=='string'||typeof r.cast!=='string'||!Array.isArray(r.beats)||r.beats.length<3||r.beats.length>Math.ceil(minutes*5)+4)throw Error('AI reja to‘liq emas.');
 let words=0,n=0;
 const beats=r.beats.map((b,i)=>{
  if(!b||typeof b.text!=='string'||!b.text.trim()||b.text.length>1800||!Array.isArray(b.shots)||b.shots.length<2||b.shots.length>4)throw Error('AI sahna yoki matn yetishmayapti.');
  words+=b.text.trim().split(/\s+/).length;
  return {id:'b'+i,text:b.text.trim(),shots:b.shots.map((s,j)=>{
   if(!s||typeof s.prompt!=='string'||s.prompt.trim().length<20||s.prompt.length>2000)throw Error('Kadr tavsifi noto‘g‘ri.');
   return {id:'s'+n++,prompt:s.prompt.trim(),speaking:s.speaking===true,code:validCode(s.code),motion:motions.includes(s.motion)?s.motion:motions[(i+j)%motions.length]!,weather:weathers.includes(s.weather)?s.weather:'none',focus:[.5,.5] as [number,number]};
  })};
 });
 if(words<minutes*75||words>minutes*175)throw Error('Ssenariy uzunligi talabga mos emas. Mavjud ish almashtirilmadi.');
 return {title:r.title.slice(0,160),cast:r.cast.slice(0,1800),beats};
}
export function filmPrompt(topic:string,minutes:number,vertical=false,language="English"){
 return `Write an original professional ${language} horror story for ${minutes} minutes, about ${minutes*110} words, topic ${JSON.stringify(topic)}. Open with a specific year, place and impossible event within ten seconds. Treat it as fiction. Use conversational sentences, a plausible explanation, an impossible reveal, a trap, escalation and a consequence. Use short standalone dialogue beats between narration. Set speaking true only for shots showing the protagonist saying that beat aloud, never for narrator or radio. ${vertical?'Finish on a cliffhanger. Plan 3-4 shots per beat, 1.5-4 seconds each.':'Aim for 4-8 seconds per shot and a chilling aftermath.'} no copied characters. Divide into ${Math.max(3,Math.ceil(minutes*(vertical?5:3)))} chronological narration beats with 3 distinct shots each. This is for a CODE-DRAWN 2D animation engine, NOT image or video generation. Each shot must specify a motion and weather, and a supported animated location, action, framing, facing direction and fear. Use diverse scene compositions and actions matching the narration. The engine supports these locations: ${locations.join(', ')}; actions: ${actions.join(', ')}. Use 'none' for establishing shots, use 'detail' only for radio, tape, logbook, key. Return ONLY JSON {"title":"..","cast":"original recurring adult female protagonist in muted green coat, dark hair and burgundy scarf","beats":[{"text":"spoken narration","shots":[{"speaking":false,"prompt":"specific action and setting","motion":"push|pull|left|right|handheld","weather":"rain|dust|none","code":{"location":"office","action":"listen","framing":"wide|medium|close|detail","side":1,"fear":0.4}}]}]}. Choose one supported value for each field, side 1 or -1, fear 0 to 1. No image/video requests or URLs.`;
}
export async function loadArt(src:string):Promise<HTMLImageElement>{return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(Error('Rasm ochilmadi.'));i.src=src;});}
export async function loadMotion(src:string):Promise<HTMLVideoElement>{return new Promise((resolve,reject)=>{const v=document.createElement('video');v.muted=true;v.preload='auto';v.playsInline=true;const timer=setTimeout(()=>reject(Error('Video kadr yuklanmadi.')),20000);v.onloadeddata=()=>{clearTimeout(timer);if(!Number.isFinite(v.duration)||v.duration<=0)reject(Error('Video davomiyligi noto‘g‘ri.'));else resolve(v);};v.onerror=()=>{clearTimeout(timer);reject(Error('Video kadr ochilmadi.'));};v.src=src;});}
const cutAt=(cuts:Cut[],t:number)=>cuts.find(c=>t>=c.start&&t<c.end)||cuts.at(-1);
export async function seekMotion(cuts:Cut[],t:number,signal?:AbortSignal,wait=true){
 const cut=cutAt(cuts,t),v=cut?.image;
 if(!cut||!(v instanceof HTMLVideoElement))return;
 const target=Math.max(0,Math.min(v.duration-.05,t-cut.start));
 if(Math.abs(v.currentTime-target)<.018||(!wait&&v.seeking))return;
 if(!wait){v.currentTime=target;return;}
 await new Promise<void>((resolve,reject)=>{const done=(e?:Error)=>{clearTimeout(timer);v.removeEventListener('seeked',ok);signal?.removeEventListener('abort',abort);e?reject(e):resolve();};const ok=()=>done();const abort=()=>done(new DOMException('Cancelled','AbortError'));const timer=setTimeout(()=>done(Error('Video kadr vaqti ochilmadi.')),8000);v.addEventListener('seeked',ok,{once:true});signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}v.currentTime=target;});
}
export function envelope(audio:AudioBuffer){
 const out=new Float32Array(Math.ceil(audio.duration*30)),samples=audio.getChannelData(0);
 for(let k=0;k<out.length;k++){
 const a=Math.floor(k*audio.sampleRate/30),b=Math.min(samples.length,Math.floor((k+1)*audio.sampleRate/30));
 let sum=0;for(let i=a;i<b;i++)sum+=samples[i]!**2;
 const level=Math.sqrt(sum/Math.max(1,b-a));out[k]=level<.012?0:Math.min(1,(level-.012)*8);
 }return out;
}
function caption(c:CanvasRenderingContext2D,cut:Cut,t:number,w:number,h:number){
 const words=cut.words;if(!words?.length)return;
 const r=(t-(cut.beatStart??cut.start))/((cut.beatEnd??cut.end)-(cut.beatStart??cut.start));
 const i=Math.floor(Math.min(words.length-1,Math.max(0,r*words.length))/3)*3;
 const line=words.slice(i,i+3).join(' ').toUpperCase();
 c.save();c.font='900 '+Math.round(w*.078)+'px Arial, sans-serif';c.textAlign='center';c.lineJoin='round';c.lineWidth=w*.014;c.strokeStyle='#09090d';c.fillStyle=(cut.shot.code?.fear??0)>.75?'#ffda52':'#fff';
 c.strokeText(line,w*.5,h*.81,w*.88);c.fillText(line,w*.5,h*.81,w*.88);c.restore();
}
export function timeline(film:Film,images:Record<string,Source>,durations:number[],coded=false,audio?:AudioBuffer):Cut[]{
 const levels=audio?envelope(audio):undefined;
 if(durations.length!==film.beats.length||durations.some(d=>!Number.isFinite(d)||d<=0))throw Error('Ovoz va kadrlar vaqti mos emas.');
 let t=0;const cuts:Cut[]=[];
 film.beats.forEach((b,i)=>{const end=t+durations[i]!,words=b.text.trim().split(/\s+/);b.shots.forEach((shot,j)=>{const image=images[shot.id];if(!image&&!coded)throw Error('Kadr yetishmayapti: '+shot.id);cuts.push({words,beatStart:t,beatEnd:end,levels,shot:coded?{...shot,code:shotCode(shot,cuts.length),atlas:undefined,tile:undefined,animation:undefined}:shot,image:coded?undefined:image,start:t+(end-t)*j/b.shots.length,end:t+(end-t)*(j+1)/b.shots.length});});t=end;});return cuts;
}
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const rand=(n:number)=>{const x=Math.sin(n*127.1+7.7)*43758.5453;return x-Math.floor(x);};
export function drawCinema(ctx:CanvasRenderingContext2D,cuts:Cut[],time:number,w:number,h:number){
 const cut=cuts.find(c=>time>=c.start&&time<c.end)||cuts.at(-1);ctx.fillStyle='#080b0f';ctx.fillRect(0,0,w,h);if(!cut)return;
 const {shot,image}=cut;if(!image){drawCodeAnimation(ctx,shot,cuts.indexOf(cut),time-cut.start,cut.end-cut.start,w,h,shot.speaking?(cut.levels?.[Math.floor(time*30)]??0):0);if(h>w)caption(ctx,cut,time,w,h);const fade=Math.min(1,time/.45,Math.max(0,(cuts.at(-1)!.end-time)/.8));if(fade<1){ctx.fillStyle='rgba(0,0,0,'+(1-fade)+')';ctx.fillRect(0,0,w,h);}return;}const p=clamp((time-cut.start)/(cut.end-cut.start)),smooth=.5-.5*Math.cos(p*Math.PI);
 let sx=0,sy=0,sw=image instanceof HTMLVideoElement?image.videoWidth:image.naturalWidth,sh=image instanceof HTMLVideoElement?image.videoHeight:image.naturalHeight;if(!sw||!sh)return;
 if(!(image instanceof HTMLVideoElement)&&shot.animation){const a=shot.animation,elapsed=Math.max(0,Math.floor((time-cut.start-a.delay)*a.fps)),index=elapsed>=a.frames*(a.loops??1)?a.frames-1:elapsed%a.frames;sw/=a.cols;sh/=a.rows;sx=index%a.cols*sw+2;sy=Math.floor(index/a.cols)*sh+2;sw-=4;sh-=4;}
 else if(!(image instanceof HTMLVideoElement)&&shot.tile!==undefined){sw/=2;sh/=2;sx=(shot.tile%2)*sw+3;sy=Math.floor(shot.tile/2)*sh+3;sw-=6;sh-=6;}
 // A new composition every cut, no tiled-image borders; crop around the chosen focus.
 const cover=Math.max(w/sw,h/sh),zoom=shot.motion==='pull'?1.23-.17*smooth:shot.motion==='push'?1.03+.20*smooth:1.14;
 const cw=w/(cover*zoom),ch=h/(cover*zoom),dx=shot.motion==='left'?(smooth-.5)*.72:shot.motion==='right'?(.5-smooth)*.72:0;
 const fx=clamp(shot.focus[0]+dx),fy=clamp(shot.focus[1]);
 const cx=sx+(sw-cw)*fx,cy=sy+(sh-ch)*fy;
 const shake=shot.motion==='handheld'?Math.sin(time*5)*w*.002:0;
 ctx.save();ctx.translate(shake,shot.motion==='handheld'?Math.cos(time*7)*h*.002:0);ctx.drawImage(image,cx,cy,cw,ch,-3,-3,w+6,h+6);ctx.restore();
 // Atmospheric motion belongs to the location, not a constantly moving stick character.
 if(shot.weather==='rain'){ctx.strokeStyle='rgba(178,206,209,.20)';ctx.lineWidth=Math.max(.6,w/1600);ctx.beginPath();for(let i=0;i<75;i++){const x=(rand(i)*w-time*(60+rand(i+100)*50)+w*100)%w,y=(rand(i+100)*h+time*(290+rand(i+200)*180))%h;ctx.moveTo(x,y);ctx.lineTo(x-9,y+24+rand(i+300)*17);}ctx.stroke();}
 if(shot.weather==='dust'){ctx.fillStyle='rgba(222,201,147,.10)';for(let i=0;i<18;i++){const x=(rand(i)*w+time*5)%w,y=(rand(i+80)*h+Math.sin(time*.7+i)*12+h)%h;ctx.fillRect(x,y,1.8,1.8);}}
 const v=ctx.createRadialGradient(w*.5,h*.45,h*.28,w*.5,h*.48,w*.68);v.addColorStop(0,'transparent');v.addColorStop(1,'rgba(0,0,0,.43)');ctx.fillStyle=v;ctx.fillRect(0,0,w,h);
 const f=Math.min(1,time/.55,Math.max(0,(cuts.at(-1)!.end-time)/.9));if(f<1){ctx.fillStyle='rgba(0,0,0,'+(1-f)+')';ctx.fillRect(0,0,w,h);}
}
export async function joinSpeech(parts:Uint8Array[],pause=.24):Promise<{audio:AudioBuffer;durations:number[]}>{
 const ac=new AudioContext({sampleRate:24000});
 try{const decoded:AudioBuffer[]=[];for(const bytes of parts)decoded.push(await ac.decodeAudioData(bytes.slice().buffer));const rate=ac.sampleRate,gap=Math.round(rate*pause);const durations=decoded.map((p,i)=>(p.length+(i===decoded.length-1?0:gap))/rate);
 const audio=new AudioBuffer({numberOfChannels:1,length:decoded.reduce((n,p)=>n+p.length,0)+gap*(decoded.length-1),sampleRate:rate});let o=0;const out=audio.getChannelData(0);for(const [i,p] of decoded.entries()){for(let c=0;c<p.numberOfChannels;c++)for(let k=0;k<p.length;k++)out[o+k]!+=p.getChannelData(c)[k]!/p.numberOfChannels;o+=p.length+(i===decoded.length-1?0:gap);}return {audio,durations};
 }finally{await ac.close();}
}
export async function decodeAudio(bytes:ArrayBuffer){const ac=new AudioContext({sampleRate:24000});try{return await ac.decodeAudioData(bytes);}finally{await ac.close();}}
export async function exportCinema(cuts:Cut[],voice:AudioBuffer,signal:AbortSignal,report:(s:string)=>void,hd=true,vertical=false){
 if(typeof VideoEncoder==='undefined')throw Error('Chrome/Edge WebCodecs kerak.');
 const end=cuts.at(-1)?.end??0;if(!end||Math.abs(end-voice.duration)>.1)throw Error('Audio va kadrlar sinxron emas.');
 const canvas=document.createElement('canvas');canvas.width=vertical?(hd?1080:720):(hd?1920:1280);canvas.height=vertical?(hd?1920:1280):(hd?1080:720);const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas ishlamadi.');
 const fps=30,frames=Math.ceil(voice.duration*fps),codecs={numberOfChannels:voice.numberOfChannels,sampleRate:voice.sampleRate};const codec=await canEncodeAudio('aac',codecs)?'aac':await canEncodeAudio('opus',codecs)?'opus':null;if(!codec)throw Error('Audio kodek topilmadi.');
 const parts:Blob[]=[];let position=0;
 const output=new Output({format:new Mp4OutputFormat({fastStart:'fragmented',minimumFragmentDuration:4}),target:new StreamTarget(new WritableStream({write(chunk){if(chunk.position!==position)throw Error('MP4 sequence error');parts.push(new Blob([chunk.data]));position+=chunk.data.byteLength;}}),{chunked:true,chunkSize:4*1024*1024})});
 const video=new CanvasSource(canvas,{codec:'avc',bitrate:hd?2_600_000:1_500_000,keyFrameInterval:2});const sound=new AudioBufferSource({codec,bitrate:128000});output.addVideoTrack(video,{frameRate:fps});output.addAudioTrack(sound);await output.start();
 let offset=0;const block=async()=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');const n=Math.min(voice.length-offset,voice.sampleRate*4);if(!n)return;const a=new AudioBuffer({length:n,numberOfChannels:voice.numberOfChannels,sampleRate:voice.sampleRate});for(let i=0;i<voice.numberOfChannels;i++)a.copyToChannel(voice.getChannelData(i).subarray(offset,offset+n),i);await sound.add(a);offset+=n;};
 try{for(let i=0;i<frames;i++){if(signal.aborted)throw new DOMException('Cancelled','AbortError');const t=i/fps;if(offset<voice.length&&t*voice.sampleRate>=offset-1)await block();await seekMotion(cuts,t,signal);drawCinema(ctx,cuts,t,canvas.width,canvas.height);await video.add(t,1/fps);if(i%fps===0){report('MP4 '+Math.round(i/frames*100)+'%');await new Promise(r=>setTimeout(r,0));}}while(offset<voice.length)await block();sound.close();video.close();await output.finalize();}
 catch(e){await output.cancel().catch(()=>undefined);throw e;}if(!position)throw Error('MP4 bo‘sh.');return new Blob(parts,{type:'video/mp4'});
}

