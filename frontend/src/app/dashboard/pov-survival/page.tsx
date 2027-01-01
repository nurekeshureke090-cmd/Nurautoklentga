'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createHorrorTextAI} from '@/lib/horror2d/text-ai';
import {generateHorrorPiperVoice} from '@/lib/horror2d/piper-voice';
import {compactCloudMedia} from '@/lib/studio-media-cloud';
import {aiApi} from '@/lib/api';
import {BLACKOUT,DEMO,fromScript,previewIdea,chapterCount,generateSurvival,narration,planShots,words,type Timing,type Story} from '@/lib/pov-survival/story';
import {renderSurvival} from '@/lib/pov-survival/render';
import {exportSurvival} from '@/lib/pov-survival/export';
import {rank,sample,themes,type Theme} from '@/lib/pov-survival/trends';
const storage='nurauto.pov-survival.v1';
const field='w-full rounded-lg border border-white/15 bg-black/30 p-3 text-sm text-white';
const button='rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-40';
const primary='rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-40';
const clock=(t:number)=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export default function PovSurvival(){
 const [topic,setTopic]=useState('');const [minutes,setMinutes]=useState(30);const [story,setStory]=useState<Story>({topic:'',minutes:30,outline:[],chapters:[]});
 const [model,setModel]=useState('auto-select'),[models,setModels]=useState<string[]>([]),[actual,setActual]=useState('');
 const [busy,setBusy]=useState(''),[status,setStatus]=useState('Ready'),[error,setError]=useState('');
 const [time,setTime]=useState(0),[playing,setPlaying]=useState(false),[hd,setHd]=useState(false);
 const [audio,setAudio]=useState<{bytes:Uint8Array;duration:number;timings:Timing[];script:string}|null>(null);
 const canvas=useRef<HTMLCanvasElement>(null),controller=useRef<AbortController|null>(null),voice=useRef<HTMLAudioElement>(null);
 const text=useMemo(()=>narration(story),[story]), validAudio=audio?.script===text?audio:null;
 const shots=useMemo(()=>planShots(story,validAudio?.duration,validAudio?.timings),[story,validAudio]);const duration=shots.at(-1)?.end??0;const current=shots.find(s=>time>=s.start&&time<s.end)??shots.at(-1);
 const [voiceUrl,setVoiceUrl]=useState('');
 const touched=useRef(false);
 const [pick,setPick]=useState<{topic:string;source:string}|null>(null);
 const [draft,setDraft]=useState('');
 const [concept,setConcept]=useState(false);
 const showIdea=(idea:string)=>{
   touched.current=true;setConcept(true);setPlaying(false);voice.current?.pause();setTime(0);setAudio(null);setStory(previewIdea(idea));setTopic(idea);
 };
 useEffect(()=>{
   const controller=new AbortController();
   async function suggest(){
     let ranking=rank(sample),source='Saved sample · Your Other Life + 2Q · 9 videos';
     try{
       const r=await fetch('/pov-trends',{cache:'no-store',signal:controller.signal});
       if(r.ok){
         const data=await r.json() as {ranking:Theme[],sources:string[],count:number};
         if(data.ranking?.length){ranking=data.ranking;source=data.sources.join(' + ')+' · '+data.count+' recent videos';}
       }
     }catch{/* Offline sample */}
     if(controller.signal.aborted)return;
     let visit=0;
     try{visit=Number(localStorage.getItem(storage+'.visit'))||0;localStorage.setItem(storage+'.visit',String(visit+1));}catch{}
     const pool=ranking.slice(0,3);
     const ideas=themes[pool[visit%pool.length]!]!.ideas;
     const idea=ideas[Math.floor(visit/pool.length)%ideas.length]!;
     setPick({topic:idea,source});
     if(!touched.current)showIdea(idea);
   }
   void suggest();return()=>controller.abort();
 },[]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(storage)||'null') as Story|null;if(saved?.chapters?.length||saved?.outline?.length){touched.current=true;
 const upgraded=saved.model==='author-script'&&saved.chapters.length&&!saved.chapters[0]?.beats[0]?.set?
   fromScript(saved.topic,saved.minutes,saved.chapters.map(ch=>'['+ch.elapsed+']\n'+ch.beats.map(b=>b.text).join('\n')).join('\n\n')):saved;
 setStory(upgraded);setTopic(saved.topic);setMinutes(saved.minutes);if(saved.model&&saved.model!=='author-script')setModel(saved.model);}else{const pref=localStorage.getItem('nurauto.horror.gateway-model');if(pref)setModel(pref);}}catch{}},[]);
 useEffect(()=>{if(!validAudio){setVoiceUrl('');return;}const u=URL.createObjectURL(new Blob([validAudio.bytes.slice().buffer as ArrayBuffer],{type:'audio/wav'}));setVoiceUrl(u);return()=>URL.revokeObjectURL(u);},[validAudio]);
 const playhead=useRef(0);
 useEffect(()=>{if(!playing){playhead.current=time;const ctx=canvas.current?.getContext('2d');if(ctx)renderSurvival(ctx,shots,time);}},[shots,time,playing]);
 useEffect(()=>{
   if(!playing)return;
   const ctx=canvas.current?.getContext('2d');
   let frame=0,last=performance.now(),published=0;
   const tick=(now:number)=>{
     const audio=voice.current;
     const next=Math.min(duration,audio&&!audio.paused?audio.currentTime:playhead.current+Math.max(0,now-last)/1000);
     last=now;playhead.current=next;
     if(ctx)renderSurvival(ctx,shots,next);
     if(now-published>150||next>=duration){setTime(next);published=now;}
     if(next<duration)frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[playing,duration,shots]);
 useEffect(()=>{if(time>=duration&&playing){setPlaying(false);voice.current?.pause();}},[time,duration,playing]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 const save=(s:Story)=>{setStory(s);try{localStorage.setItem(storage,JSON.stringify(s));}catch{setStatus('Browser storage full; download the project before leaving.');}};
 const run=async(label:string,fn:(s:AbortSignal)=>Promise<void>)=>{if(controller.current)return;const c=new AbortController();controller.current=c;setBusy(label);setError('');setPlaying(false);voice.current?.pause();try{await fn(c.signal);}catch(e){setError(c.signal.aborted?'Cancelled. Completed chapters remain saved.':e instanceof Error?e.message:String(e));}finally{controller.current=null;setBusy('');}};
 const load=()=>run('models',async s=>{const c=await aiApi.horrorGatewayModels(s);setModels([...new Set([...c.configured,...c.catalog.models])]);setStatus(c.catalog.message);});
 const generate=(resume:boolean)=>{if(!topic.trim()||!window.confirm('The story topic is sent to your configured FreeLLMAPI gateway. Model quota may be used. Continue?'))return;void run('story',async signal=>{setConcept(false);touched.current=true;const initial=resume?story:{topic:topic.trim(),minutes,outline:[],chapters:[],model};setTime(0);setAudio(null);save(initial);let used=model;const ai=createHorrorTextAI('server',setStatus,{model,fallbacks:[],onModel:m=>{used=m;setActual(m);}});await generateSurvival(ai,initial,s=>save({...s,model:used}),setStatus,signal);});};
 const voiceBuild=async(signal:AbortSignal)=>{if(validAudio)return validAudio;const wav=await generateHorrorPiperVoice('pov-'+story.topic.slice(0,80),text,signal,setStatus,undefined,'normal',true,story.minutes>1?story.minutes*60:undefined);const result={timings:wav.narration.timings,bytes:wav.bytes,duration:wav.duration,script:text};setAudio(result);setTime(0);setStatus('Piper voice ready · '+clock(wav.duration));return result;};
 const [lastExport,setLastExport]=useState<Blob|null>(null);
 const importVoice=(files:File[])=>void run('import',async signal=>{
  const wav=files.find(f=>/\.wav$/i.test(f.name)),marks=files.find(f=>/\.json$/i.test(f.name));
  if(!wav||wav.size>256*1024*1024)throw Error('Select a WAV under 256 MiB.');
  const bytes=new Uint8Array(await wav.arrayBuffer());
  if(String.fromCharCode(...bytes.slice(8,12))!=='WAVE')throw Error('Invalid WAV header.');
  const ctx=new AudioContext({sampleRate:24000});
  try{
   const {duration}=await ctx.decodeAudioData(bytes.slice().buffer);
   if(duration>7200||!duration)throw Error('Unsupported recording length.');
   if(marks&&marks.size>4000000)throw Error('Timing file too large.');
   const timings:Timing[]=marks?JSON.parse(await marks.text()):[];
   const normalize=(s:string)=>s.trim().replace(/\s+/g,' ');
   if(!Array.isArray(timings)||timings.some((m,i)=>!m||typeof m.text!=='string'||!Number.isFinite(m.start)||!Number.isFinite(m.end)||m.start<0||m.end<=m.start||m.end>duration+.05||(i>0&&m.start<timings[i-1]!.end-.01))||
    (marks&&normalize(timings.map(x=>x.text).join(' '))!==normalize(text)))throw Error('Timings must match this narration and WAV.');
   if(signal.aborted)return;
   setAudio({bytes,duration,script:text,timings});setTime(0);setStatus('Local WAV ready · '+clock(duration));
  }finally{await ctx.close();}
 });
 const seek=(n:number)=>{playhead.current=n;setTime(n);if(voice.current)voice.current.currentTime=n;};
 const toggle=()=>{if(playing){setTime(playhead.current);setPlaying(false);voice.current?.pause();return;}if(time>=duration)seek(0);if(voiceUrl&&voice.current)void voice.current.play().catch(e=>setError(String(e)));setPlaying(true);};
 const isDemo=story.minutes===1&&story.outline.length===0;const completed=isDemo||story.model==='author-script'||story.chapters.length===chapterCount(story.minutes);
 return <main className="mx-auto max-w-[1500px] space-y-5 pb-12">
 <header className="flex flex-wrap items-end justify-between gap-4"><a className="rounded-lg bg-teal-700 px-4 py-2 text-sm text-white" href="/dashboard/horror/cinematic">Illustrated Horror Cinema</a><div><p className="text-xs font-semibold tracking-[.23em] text-teal-300">NURAUTO / CREATIVE STUDIO</p><h1 className="mt-1 text-3xl font-bold text-white">POV Survival Studio</h1><p className="mt-1 text-sm text-slate-400">Original second-person survival stories · animated 2D scenes · voice and MP4</p></div><span className="rounded-full border border-teal-500/30 px-3 py-1 text-sm text-teal-200">{completed?'Storyboard ready':'Draft · resumable'}</span></header>
 <section className="rounded-xl border border-teal-400/30 bg-teal-950/40 p-4">
 <p className="text-xs uppercase tracking-widest text-teal-300">Survival pick · {pick?.source||'Checking YouTube channels…'}</p>
 {pick&&<div className="mt-2 flex flex-wrap items-center justify-between gap-2"><h2 className="max-w-3xl text-lg font-semibold text-white">{pick.topic}</h2>{(!concept||topic!==pick.topic)&&<button className={button} disabled={!!busy} onClick={()=>showIdea(pick.topic)}>Use this topic</button>}</div>}
 </section>
 <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
 <section className="space-y-4 rounded-2xl border border-white/10 bg-[#10202a] p-4"><h2 className="font-semibold text-white">Story setup</h2><label className="block text-sm text-slate-300">Premise<textarea className={field+' mt-1 min-h-24'} value={topic} disabled={!!busy} onChange={e=>{touched.current=true;setTopic(e.target.value);}}/></label>

 <label className="block text-sm text-slate-300">Target length<select className={field+' mt-1'} value={minutes} disabled={!!busy} onChange={e=>setMinutes(Number(e.target.value))}>{[5,10,20,30].map(m=><option key={m} value={m}>{m} minutes</option>)}</select></label>
 <label className="block text-sm text-slate-300">FreeLLMAPI model<select className={field+' mt-1'} value={model} disabled={!!busy} onChange={e=>setModel(e.target.value)}>{[...new Set(['auto-select',model,...models])].map(m=><option key={m} value={m}>{m}</option>)}</select></label>
 <button className={button} disabled={!!busy} onClick={()=>void load()}>Load available models</button>{actual&&<p className="text-xs text-teal-300">Used: {actual}</p>}
 <div className="grid gap-2"><button className={primary} disabled={!!busy||!topic.trim()} onClick={()=>generate(false)}>Generate story + storyboard</button>{!completed&&story.outline.length>0&&<button className={button} disabled={!!busy||story.topic!==topic||story.minutes!==minutes} onClick={()=>generate(true)}>Resume saved chapters</button>}<button className={button} disabled={!!busy} onClick={()=>{if(!completed&&!window.confirm('Show demo? The saved draft remains in storage.'))return;touched.current=true;setConcept(false);setStory(DEMO);setTopic(DEMO.topic);setTime(0);setAudio(null);setPlaying(false);voice.current?.pause();}}>Preview generator train</button><button className={button} disabled={!!busy} onClick={()=>{if(!completed&&!window.confirm('Show demo? The saved draft remains in storage.'))return;touched.current=true;setConcept(false);setStory(BLACKOUT);setTopic(BLACKOUT.topic);setTime(0);setAudio(null);setPlaying(false);voice.current?.pause();}}>Preview city blackout</button></div>
 <details><summary className="cursor-pointer text-sm text-teal-200">Cloud media storage</summary>
 <p className="my-2 text-xs text-slate-400">Convert your encrypted cloud media to a smaller binary format. All projects and videos are preserved. You can stop and resume.</p>
 <button className={button} disabled={!!busy} onClick={()=>void run('compact',async signal=>{setStatus('Checking storage…');await compactCloudMedia(signal,setStatus);})}>Optimize my cloud storage</button></details>
 <details><summary className="cursor-pointer text-sm text-teal-200">Import narration</summary>
 <p className="my-2 text-xs text-slate-400">English script. Separate scenes with blank lines. Optional [Day 1] labels are silent. Import replaces the current local draft.</p>
 <textarea aria-label="Narration script" className={field+' min-h-36'} value={draft} onChange={e=>setDraft(e.target.value)} disabled={!!busy}/>
 <button className={button} disabled={!!busy||!draft.trim()||!topic.trim()} onClick={()=>{
  try{const next=fromScript(topic,minutes,draft);if(!window.confirm('Replace this local storyboard with the pasted script?'))return;
   touched.current=true;voice.current?.pause();setPlaying(false);setConcept(false);setTime(0);setAudio(null);save(next);setError('');setStatus('Script imported');setDraft('');
  }catch(e){setError(String(e));}
 }}>Build from script</button></details>
 <p className="text-xs text-slate-400">Chapters are generated separately and saved after each successful response. English narration; no video is made until export is requested.</p>
 <div role="status" className="rounded-lg bg-black/25 p-3 text-sm text-slate-200">{status}{busy&&<button className="ml-2 text-amber-300 underline" onClick={()=>controller.current?.abort()}>Cancel</button>}{error&&<p role="alert" className="mt-2 text-red-300">{error}</p>}</div>
 </section>
 <section className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-[#10202a] p-4"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold text-white">{concept?'Concept preview':story.topic||'Preparing preview…'}</h2><div className="flex gap-3 text-xs text-slate-400"><span>{shots.length} shots</span><span>{new Set(shots.map(s=>s.location)).size} locations</span><span>{words(text)} words</span></div></div>
 <canvas aria-label="Animated survival video preview" className="aspect-video w-full rounded-xl bg-[#172734]" ref={canvas} width={1280} height={720}/>
 <audio ref={voice} src={voiceUrl||undefined} preload="metadata"/>
 <div className="flex items-center gap-3"><button className={button} disabled={!shots.length} onClick={toggle}>{playing?'Pause':'Play preview'}</button><span className="text-xs text-slate-300">{clock(time)} / {clock(duration)}</span><input aria-label="Timeline" type="range" min={0} max={duration||1} step={.1} value={Math.min(time,duration)} className="min-w-0 flex-1 accent-teal-400" onChange={e=>seek(Number(e.target.value))}/></div>
 <div className="rounded-lg border border-white/10 p-3"><div className="text-xs uppercase tracking-wider text-teal-300">{current?.location} · {current?.action} · {current?.angle} · {current?.weather}</div><p className="mt-2 text-sm text-slate-200">{current?.text||'Generate a story to see its animated shots.'}</p></div>
 <div className="flex flex-wrap gap-2"><button className={button} disabled={!!busy||!completed||!text} onClick={()=>void run('voice',async s=>{await voiceBuild(s);})}>Generate Piper narration</button><button className={button} disabled={!validAudio||!!busy} onClick={()=>validAudio&&download(new Blob([validAudio.bytes.slice().buffer as ArrayBuffer],{type:'audio/wav'}),'pov-survival.wav')}>Download WAV</button><select aria-label="Export resolution" className={button+' bg-[#182e38] text-white'} value={hd?'1080':'720'} onChange={e=>setHd(e.target.value==='1080')} disabled={!!busy}><option value="720">720p</option><option value="1080">1080p</option></select><button className={primary} disabled={!!busy||!completed||!text} onClick={()=>void run('export',async signal=>{const a=await voiceBuild(signal);setLastExport(null);const blob=await exportSurvival(story,a.bytes,signal,setStatus,hd,a.timings);setLastExport(blob);download(blob,'pov-survival.mp4');setStatus('MP4 exported · '+clock(a.duration));})}>Export narrated MP4</button>{lastExport&&<button className={button} onClick={()=>download(lastExport,'pov-survival.mp4')}>Save last MP4 again ({Math.round(lastExport.size/1048576)} MiB)</button>}</div>
 <details><summary className="cursor-pointer text-sm text-teal-200">Use a local voice recording</summary>
 <label className="text-xs text-slate-300">Choose a WAV and optionally a matching JSON array of text, start and end in seconds. Files stay on this device.
 <input className={field} type="file" disabled={!!busy||!text||!completed} multiple accept=".wav,.json" onChange={e=>{const f=Array.from(e.currentTarget.files??[]);e.currentTarget.value='';if(f.length)importVoice(f);}}/></label></details>
 </section></div>
 <section className="space-y-3 rounded-2xl border border-white/10 bg-[#10202a] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-white">Storyboard & narration</h2><div className="flex gap-2"><button className={button} disabled={!text} onClick={()=>download(new Blob([text],{type:'text/plain'}),'pov-survival.txt')}>Script TXT</button><button className={button} disabled={!shots.length} onClick={()=>download(new Blob([JSON.stringify({story,shots},null,2)],{type:'application/json'}),'pov-survival.json')}>Project JSON</button></div></div><p className="text-xs text-slate-400">{story.model==='author-script'?'Author script':concept?'Concept preview':isDemo?'Demo':story.chapters.length+' / '+chapterCount(story.minutes)+' chapters'} · Select a shot to preview; expand a chapter to edit its narration.</p>
 <div className="flex gap-2 overflow-x-auto pb-2">{shots.map(s=><button key={s.index} onClick={()=>seek(s.start)} className={'min-w-32 rounded-lg border p-3 text-left text-xs '+(current?.index===s.index?'border-teal-400 bg-teal-900/40':'border-white/10 bg-black/20')}><strong className="text-white">{clock(s.start)} · {s.angle}</strong><div className="mt-1 text-slate-300">{s.location} / {s.action}</div></button>)}</div>
 {story.chapters.map((ch,ci)=><details key={ci} className="rounded-lg border border-white/10 p-3"><summary className="cursor-pointer font-medium text-white">{ci+1}. {ch.title} · {ch.elapsed} · {ch.beats.length} beats</summary>{ch.beats.map((b,bi)=><label key={bi} className="mt-3 block text-xs text-slate-400">{b.location} / {b.angle} / {b.action}<textarea className={field+' mt-1'} value={b.text} disabled={!!busy} onChange={e=>{const chapters=story.chapters.map((x,i)=>i!==ci?x:{...x,beats:x.beats.map((y,j)=>j!==bi?y:{...y,text:e.target.value})});if(isDemo)setStory({...story,chapters});else save({...story,chapters});setAudio(null);setPlaying(false);voice.current?.pause();}}/></label>)}</details>)}
 </section></main>;
}
