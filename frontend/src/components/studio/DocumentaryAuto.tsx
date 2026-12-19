'use client';
import { useEffect, useRef, useState } from 'react';
import { scriptApi } from '@/lib/api';
import { AISTUDIO_BACKGROUND_ZIP, aiStudioBackgroundReady, aiStudioSpeak } from '@/lib/aistudio-tts';
import { geminiStyleForNiche } from '@/lib/gemini-tts';
import { concatAudioToWav, splitIntoChunks } from '@/lib/horror2d/audio';
import { pavoBridgeMessage, pavoBridgeReady, pavoGenerateVideos } from '@/lib/pavo-video';
import { listArchives, patchDraft, readDraft, restoreArchive, type DocumentaryDraft } from '@/lib/documentary2d/draft';
import { hookPrompt } from '@/lib/documentary2d/hook';

type Props = { history:boolean; initialTopic:string; onReady:(script:string,audio:Blob,topic:string,hook?:Blob)=>Promise<void> };
export default function DocumentaryAuto({history,initialTopic,onReady}:Props) {
  const [topic,setTopic]=useState(initialTopic);  const [lang,setLang]=useState<'en'|'uz'>('en');const [minutes,setMinutes]=useState(1);
  const [draft,setDraft]=useState<DocumentaryDraft>({});const [archives,setArchives]=useState<string[]>([]);const [loaded,setLoaded]=useState(false);const [bridgeHost,setBridgeHost]=useState(false);const [working,setWorking]=useState('');const [message,setMessage]=useState('');const [error,setError]=useState('');
  const active=useRef(false);const stop=useRef<AbortController|null>(null);
  useEffect(()=>{setBridgeHost(location.hostname==='localhost' || /^nurautoklentga(-[a-z0-9-]+)?\.vercel\.app$/.test(location.hostname));},[]);
  useEffect(()=>{let alive=true;readDraft().then(d=>{if(alive){setDraft(d);if(d.topic)setTopic(d.topic);if(d.language)setLang(d.language);setLoaded(true);void listArchives().then(keys=>{if(alive)setArchives(keys);});}}).catch(()=>{if(alive)setError('Loyiha xotirasi ochilmadi. Avtomatik generatsiya xavfsizligi uchun ish boshlanmadi.');});return()=>{alive=false;stop.current?.abort();};},[]);
  const save=async (patch:Partial<DocumentaryDraft>,guard:{script?:string;requestId?:string;revision?:string}={},archive=false)=>{await patchDraft(patch,guard,archive);setDraft(current=>(guard.script!==undefined && current.script!==guard.script || guard.requestId!==undefined && current.scriptRequestId!==guard.requestId || guard.revision!==undefined && current.revision!==guard.revision) ? current : {...current,...patch});};
  const generateScript=async()=>{
    if(active.current || !loaded || topic.trim().length<2)return;
    if(draft.script && !window.confirm('Yangi ssenariy yaratilsa, ushbu sinov loyihasidagi avvalgi ssenariy, ovoz va hook arxivga saqlanadi. Davom etilsinmi?'))return;
    if(draft.scriptPending && !window.confirm('Oldingi ssenariy so‘rovining natijasi noma’lum. Qayta yuborish AI limitini yana sarflashi mumkin. Davom etilsinmi?'))return;
    if(!window.confirm('Mavzu tanlangan server AI xizmatiga yuboriladi; xizmat limit yoki xarajat ishlatishi mumkin. Davom etilsinmi?'))return;
    active.current=true;setWorking('script');setError('');setMessage('AI ssenariy yozmoqda…');
    try {
      const requestId=crypto.randomUUID();
      await save({scriptPending:true,scriptRequestId:requestId});
      const result=await scriptApi.wizard({topic:topic.trim(),genre:history?'historical documentary':'2D documentary',durationMinutes:minutes,language:lang,styles:['2D editorial documentary, concise visual narration, no invented facts'],format:'16:9',mode:'auto'});
      if(!result.scriptText?.trim())throw new Error('AI ssenariy qaytarmadi.');
      await save({topic:topic.trim(),language:lang,mode:history?'history':'general',script:result.scriptText.trim(),revision:requestId,scriptPending:false,voiceChunks:[],voicePending:false,hook:undefined,hookPending:false},{requestId},true);setArchives(await listArchives());setMessage('Ssenariy tayyor. Tarixiy faktlarni tekshiring.');
    } catch(e){setError(e instanceof Error?e.message:'Ssenariy yaratilmadi.');}finally{active.current=false;setWorking('');}
  };
  const generateVoice=async()=>{
    if(active.current || !draft.script || !loaded || (draft.mode && draft.mode!==(history?'history':'general')))return;
    if(!aiStudioBackgroundReady()){setError('Fonda ovoz uchun v1.13.0 kengaytmani o‘rnating va sahifani yangilang.');return;}
    if(draft.voicePending && !window.confirm('Oldingi ovoz so‘rovi yakunlangani noma’lum. Google AI Studio oynasini tekshiring: qayta yuborish limitni ikki marta sarflashi mumkin. Davom etilsinmi?'))return;
    if(!window.confirm('Ssenariy Google AI Studio’ga yuboriladi va Google hisobingiz limiti ishlatilishi mumkin. Davom etilsinmi?'))return;
    const chunks=splitIntoChunks(draft.script,900); const ready=new Map((draft.voiceChunks ?? []).map(c=>[c.id,c])); const missing=chunks.map((text,i)=>({id:String(i),text})).filter(i=>!ready.has(i.id));
    if(!missing.length){try {await save({voicePending:false},{script:draft.script,revision:draft.revision});setMessage('Barcha ovoz qismlari allaqachon tayyor.');}catch {setError('Loyiha holatini saqlab bo‘lmadi.');}return;}
    active.current=true;setWorking('voice');setError('');const controller=new AbortController();stop.current=controller;let chain=Promise.resolve();let saveError:unknown;
    try {
      await save({voicePending:true},{script:draft.script,revision:draft.revision});
      await aiStudioSpeak(missing,{voice:'Charon',style:geminiStyleForNiche(history?'entire_history':'vault_verse'),background:true,signal:controller.signal,onProgress:(m,d,t)=>setMessage(`Ovoz: ${d}/${t} · ${m}`),onItem:item=>{
        ready.set(item.id,{id:item.id,bytes:item.bytes,mimeType:item.mimeType});
        chain=chain.then(()=>save({voiceChunks:[...ready.values()]},{script:draft.script,revision:draft.revision})).catch(e=>{saveError=e;controller.abort();});
      }});
      await chain;if(saveError)throw saveError;
      if(chunks.some((_,i)=>!ready.has(String(i))))throw new Error('Ayrim ovoz qismlari qaytmadi.');
      await save({voicePending:false},{script:draft.script,revision:draft.revision});setMessage('Ovoz qismlari saqlandi.');
    }catch(e){await chain;setError(e instanceof Error?e.message:'Ovoz yaratilmagan; tayyor qismlar saqlanadi.');}finally{stop.current=null;active.current=false;setWorking('');}
  };
  const generateHook=async()=>{
    if(active.current || !draft.script || !loaded || (draft.mode && draft.mode!==(history?'history':'general')))return;if(!aiStudioBackgroundReady()){setError('Xavfsiz hook uchun v1.13.0 kengaytmani o‘rnating.');return;}if(!pavoBridgeReady()){setError(pavoBridgeMessage());return;}
    if(draft.hook && !window.confirm('Oldingi hook o‘rniga yangi Pavo videosi yaratiladi. Davom etilsinmi?'))return;
    if(draft.hookPending && !window.confirm('Oldingi Pavo so‘rovi yakunlangani noma’lum. Pavo oynasini tekshiring; qayta yuborish limitni yana sarflashi mumkin. Davom etilsinmi?'))return;
    if(!window.confirm('Mavzu va ssenariy boshi Pavo AI’ga yuboriladi. Pavo hisobi va limiti ishlatilishi mumkin. Davom etilsinmi?'))return;
    active.current=true;setWorking('hook');setError('');const controller=new AbortController();stop.current=controller;let chain=Promise.resolve();let saveError:unknown;let received=false;
    try {await save({hookPending:true},{script:draft.script,revision:draft.revision});const result=await pavoGenerateVideos([{id:'hook-1',prompt:hookPrompt(draft.topic ?? topic,draft.script,history)}],{isolate:true,signal:controller.signal,onProgress:m=>setMessage(`Pavo hook: ${m}`),onItem:clip=>{if(clip.id!=='hook-1')return;received=true;const blob=new Blob([clip.bytes as BlobPart],{type:clip.mimeType});chain=chain.then(()=>save({hook:blob},{script:draft.script,revision:draft.revision})).catch(e=>{saveError=e;controller.abort();});}});
      await chain;if(saveError)throw saveError;if(result.loginRequired)throw new Error('Pavo hisobiga kirish kerak.');if(!received)throw new Error('Pavo hook videosini qaytarmadi.');await save({hookPending:false},{script:draft.script,revision:draft.revision});setMessage('Pavo hook saqlandi.');
    } catch(e){await chain;setError(e instanceof Error?e.message:'Pavo hook yaratilmagan.');}finally{stop.current=null;active.current=false;setWorking('');}
  };
  const apply=async()=>{
    if(!draft.script || active.current || (draft.mode && draft.mode!==(history?'history':'general')))return;const chunks=splitIntoChunks(draft.script,900);const map=new Map((draft.voiceChunks ?? []).map(c=>[c.id,c.bytes]));const ordered=chunks.map((_,i)=>map.get(String(i)));
    if(ordered.some(b=>!b)){setError('Avval barcha ovoz qismlarini tayyorlang.');return;}
    if(!window.confirm(`Tayyor ssenariy va ovoz joriy oldindan ko‘rishdagi matn, ovoz va kadr rejasini almashtiradi.${draft.hook ? ' Pavo hook qo‘shiladi.' : ' Pavo hook yo‘q; video kodli sahnadan boshlanadi.'} Davom etilsinmi?`))return;
    active.current=true;setWorking('apply');setError('');try{const wav=await concatAudioToWav(ordered as Uint8Array[]);await onReady(draft.script,new Blob([wav.bytes as BlobPart],{type:'audio/wav'}),draft.topic ?? topic,draft.hook);setMessage('Ssenariy va ovoz qo‘llandi. Kadr rejasini tuzing.');}catch(e){setError(e instanceof Error?e.message:'Ovoz birlashtirilmadi.');}finally{active.current=false;setWorking('');}
  };
  const total=draft.script?splitIntoChunks(draft.script,900).length:0;
  const mismatch=!!draft.mode && draft.mode!==(history?'history':'general');
  return <section className="space-y-3 rounded-xl border border-yellow-400/30 p-4"><h2 className="font-semibold text-yellow-200">Avtomatik ssenariy, ovoz va hook</h2>
    <p className="text-xs text-gray-400">Ssenariy server AI’da, ovoz Google AI Studio’da, bitta kirish videosi Pavo’da yaratiladi. AI Studio va Pavo uchun Chrome kengaytmasi va ularda ochilgan hisoblar kerak. Fon rejimi minimallashgan oynadan foydalanadi; Google yoki Pavo uni cheklashi mumkin. Natijani yo‘qotmaslik uchun sinov oynalari avtomatik yopilmaydi.</p>
    {!bridgeHost && <p className="text-xs text-amber-200">Bu oldindan ko‘rish manzilida Chrome ko‘prigi ishlamaydi. Ovoz va Pavo uchun ruxsat etilgan sayt yoki localhost kerak.</p>}
    <label className="block text-sm">Mavzu <input className="mt-1 block w-full rounded bg-black/40 p-2" maxLength={100} value={topic} disabled={!!working} onChange={e=>setTopic(e.target.value)} placeholder="Japan, Rome, Korea..." /></label>
    <div className="flex gap-3 text-sm"><label>Til <select className="rounded bg-gray-800 p-2" value={lang} disabled={!!working} onChange={e=>setLang(e.target.value as 'en'|'uz')}><option value="en">English</option><option value="uz">O‘zbekcha</option></select></label><label>Davomiylik <select className="rounded bg-gray-800 p-2" value={minutes} disabled={!!working} onChange={e=>setMinutes(Number(e.target.value))}><option value={1}>1 daqiqa</option><option value={3}>3 daqiqa</option></select></label></div>
    <div className="flex flex-wrap gap-2"><button className="btn btn-secondary" disabled={!!working || !loaded || topic.trim().length<2} onClick={()=>void generateScript()}>1 · AI ssenariy</button><button className="btn btn-secondary" disabled={!!working || !draft.script || mismatch || !bridgeHost} onClick={()=>void generateVoice()}>2 · AI Studio ovozi</button><button className="btn btn-secondary" disabled={!!working || !draft.script || mismatch || !bridgeHost} onClick={()=>void generateHook()}>3 · Pavo hook</button><button className="btn btn-primary" disabled={!!working || mismatch || !total || (draft.voiceChunks?.length ?? 0)<total} onClick={()=>void apply()}>4 · Tayyor natijani qo‘llash</button>{working && working!=='script' && <button className="btn btn-secondary" onClick={()=>stop.current?.abort()}>To‘xtatish</button>}</div>
    <p className="text-xs text-gray-400"><a className="text-yellow-300 underline" href={AISTUDIO_BACKGROUND_ZIP} download>Fonda ovoz uchun Chrome kengaytmasi v1.13.0</a> · Ovoz: {draft.voiceChunks?.length ?? 0}/{total} qism · Hook: {draft.hook?'tayyor':'yo‘q'}. Qismlar brauzer xotirasida alohida saqlanadi.</p>
    {archives.length>0 && <details className="text-xs text-gray-300"><summary className="cursor-pointer text-yellow-300">Oldingi 2D sinov loyihalari ({archives.length})</summary><ul className="space-y-2 pt-2">{archives.map(key=><li key={key}><button disabled={!!working} className="underline" onClick={()=>void (async()=>{if(!window.confirm('Hozirgi sinov loyihasi arxivlanadi va tanlangan loyiha ochiladi. Davom etilsinmi?'))return;try{const d=await restoreArchive(key);setDraft(d);if(d.topic)setTopic(d.topic);if(d.language)setLang(d.language);setArchives(await listArchives());setMessage('Oldingi loyiha ochildi.');}catch{setError('Oldingi loyihani ochib bo‘lmadi.');}})()}>{new Date(Number(key.split(':')[1])).toLocaleString()}</button></li>)}</ul></details>}
    {mismatch && <p className="text-xs text-amber-200">Saqlangan ssenariy boshqa yo‘nalishga tegishli. Uni ishlatish uchun o‘sha yo‘nalishga qayting yoki yangi ssenariy yarating.</p>}
    {draft.script && <details><summary className="cursor-pointer text-sm text-yellow-300">AI ssenariyni ko‘rish ({draft.topic})</summary><p className="whitespace-pre-wrap text-sm text-gray-300">{draft.script}</p><p className="text-xs text-amber-200">AI tarixiy faktlarni yoki manbalarni tekshirgani tasdiqlanmagan. Nashrdan avval tekshiring.</p></details>}
    {message && <p role="status" className="text-xs text-yellow-200">{message}</p>}{error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>;
}
