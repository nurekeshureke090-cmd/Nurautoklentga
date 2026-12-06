'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { youtubeApi } from '@/lib/api';
import { googleClientId, startGoogleOAuth } from '@/lib/youtube/oauth';
import { composioYouTube, connectComposioWithConsent, retentionMcp, type OwnVideo, type RetentionReport, type PrivateYouTubeProvider } from '@/lib/youtube/marketing-mcp';
import { findRetentionDrops, parseTimestampedTranscript, retentionCurve, retentionTime } from '@/lib/youtube/retention';

function videoIdFromInput(value:string): string {
  const trimmed=value.trim();
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url=new URL(trimmed);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    const host=url.hostname.toLowerCase();
    const id=host==='youtu.be' ? url.pathname.split('/')[1] : ['youtube.com','www.youtube.com','m.youtube.com'].includes(host) ? (url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|live)\/([\w-]{11})/)?.[1]) : '';
    return id && /^[\w-]{11}$/.test(id) ? id : '';
  } catch { return ''; }
}

export default function OwnVideoRetention() {
  const [provider,setProvider]=useState<PrivateYouTubeProvider>('google');
  const [connection,setConnection]=useState('Holati tekshirilmagan');
  const [connectUrl,setConnectUrl]=useState('');
  const [videos,setVideos]=useState<OwnVideo[]>([]);
  const [channel,setChannel]=useState<{title:string;subscriberCount?:string;viewCount?:string;videoCount?:string;hiddenSubscriberCount?:boolean}|null>(null);
  const [input,setInput]=useState('');
  const [report,setReport]=useState<RetentionReport|null>(null);
  const [transcript,setTranscript]=useState('');
  const [ai,setAi]=useState<{verdict:string;fixes:string[]}|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const curve=useMemo(()=>{ if(!report) return []; try {return retentionCurve(report);} catch {return [];} },[report]);
  const lines=useMemo(()=>{try {return parseTimestampedTranscript(transcript);} catch {return [];}},[transcript]);
  const drops=useMemo(()=>findRetentionDrops(curve,lines),[curve,lines]);
  const clear=()=>{setReport(null);setAi(null);setError('');};
  const perform=async(action:()=>Promise<void>)=>{setError('');setBusy(true);try {await action();} catch(e){setError(e instanceof Error ? e.message : 'So‘rov bajarilmadi.');} finally {setBusy(false);} };
  const connectionAction=(action:'connect'|'status')=>void perform(async()=>{
    const result=action==='connect' ? await connectComposioWithConsent() : await composioYouTube('status');if(!result) return;setConnection(result.connected?'YouTube ulangan':'YouTube ulanmagan');setConnectUrl(result.url || '');
  });
  const loadChannel=()=>void perform(async()=>{
    if(!window.confirm('Ulangan kanalingizning umumiy statistikasini YouTube’dan olishni xohlaysizmi? Composio tanlangan bo‘lsa, u so‘rov va natijani qayta ishlaydi. Kvota yoki xarajat bo‘lishi mumkin.')) return;
    setChannel(null);
    const result=await retentionMcp('get_channel_overview',provider);
    if (!result || typeof result!=='object' || !('title' in result) || typeof result.title!=='string') throw new Error('Kanal ma’lumoti topilmadi. To‘g‘ri hisobni ulang.');
    setChannel(result as {title:string;subscriberCount?:string;viewCount?:string;videoCount?:string;hiddenSubscriberCount?:boolean});
  });
  const list=()=>void perform(async()=>{
    if(!window.confirm('Kanalingizning ochiq videolarini qidirish YouTube kvotasi va Composio tanlangan bo‘lsa uning limitlarini sarflashi mumkin. Davom etilsinmi?')) return;
    const data=await retentionMcp('get_all_videos',provider);
    if (!Array.isArray(data)) throw new Error('Video ro‘yxati olinmadi.');
    const items=data.filter((v):v is OwnVideo=>v && typeof v==='object' && typeof v.id==='string' && /^[\w-]{11}$/.test(v.id) && typeof v.title==='string').slice(0,20);
    setVideos(items);if(!items.length) setError('Ochiq videolar topilmadi. Video ID yoki havolasini kiriting.');
  });
  const load=()=>void perform(async()=>{
    const id=videoIdFromInput(input);
    if (!id) throw new Error('11 belgili YouTube video ID yoki video havolasini kiriting.');
    if(!window.confirm('Tanlangan videoning o‘z kanalingizga tegishliligi tekshiriladi va YouTube Analytics’dan yopiq retention ma’lumoti olinadi. Composio tanlangan bo‘lsa u so‘rov va natijani qayta ishlaydi. Kvota yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    clear();
    const data=await retentionMcp('get_video_retention',provider,id) as RetentionReport;
    if (!data || data.videoId!==id) throw new Error('Video javobi noto‘g‘ri.');
    retentionCurve(data); setReport(data);setTranscript('');
  });
  const explain=()=>void perform(async()=>{
    if(!report || !drops.length) return;
    if(!window.confirm('Video nomi, ajratilgan vaqtlar, retention farqlari va mavjud bo‘lsa shu joylardagi transkript parchalari tashqi Pollinations AI xizmatiga yuboriladi. Limit yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    setAi(null);setAi(await youtubeApi.explainRetention(report.title,drops));
  });
  const max=Math.max(1,...curve.map(p=>p.watchRatio));
  const chart=curve.map(p=>`${(p.ratio*100).toFixed(2)},${(100-p.watchRatio/max*100).toFixed(2)}`).join(' ');
  return <section className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-gray-300">
    <div><h2 className="text-lg font-bold text-white">O‘z videom: retention tahlili</h2><p className="mt-1 text-gray-400">Faqat ulangan kanalga tegishli video. Boshqa kanallarning yopiq analitikasi ko‘rinmaydi.</p></div>
    <label className="block">Ulanish usuli <select className="field-input mt-1 block" value={provider} disabled={busy} onChange={e=>{setProvider(e.target.value as PrivateYouTubeProvider);setVideos([]);setChannel(null);setInput('');setTranscript('');clear();}}><option value="google">Google</option><option value="composio">Composio (sinov)</option></select></label>
    {provider==='google' ? <p><Link href="/dashboard/youtube" className="text-yellow-300 underline">YouTube sozlamalari</Link> · <button type="button" className="text-yellow-300 underline" disabled={busy} onClick={()=>{try {if(!startGoogleOAuth(googleClientId())) setError('Google Client ID sozlanmagan.');} catch(e){setError(e instanceof Error?e.message:'Google ulanishi boshlanmadi.');}}}>Google ruxsatini ulash</button></p> : <div className="space-y-2"><p>Shaxsiy sayt hisobi va serverda Analytics ruxsati bilan sozlangan Composio kerak. Keng ruxsatlar Google/Composio’ga ham beriladi; bu sinov faqat o‘qiydi. {connection}</p><div className="flex flex-wrap gap-4"><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>connectionAction('connect')}>Composio ulash</button><button type="button" disabled={busy} className="text-yellow-300 underline" onClick={()=>connectionAction('status')}>Holatini tekshirish</button>{connectUrl && <a className="text-yellow-300 underline" href={connectUrl} target="_blank" rel="noopener noreferrer">Ulanish oynasini ochish</a>}</div></div>}
    <div><button type="button" disabled={busy} className="rounded border border-yellow-400/50 px-3 py-2 text-yellow-300 disabled:opacity-50" onClick={loadChannel}>O‘z kanalim statistikasini olish</button>{channel && <div className="mt-2 rounded border border-white/10 p-3"><h3 className="font-semibold text-white">{channel.title}</h3><p className="mt-1 text-xs text-gray-400">Jami ko‘rishlar: {channel.viewCount ?? 'mavjud emas'} · Videolar: {channel.videoCount ?? 'mavjud emas'} · Obunachilar: {channel.hiddenSubscriberCount ? 'yashirilgan' : channel.subscriberCount ?? 'mavjud emas'}</p><p className="mt-1 text-xs text-gray-400">YouTube’dagi umumiy hisob; bu davr bo‘yicha o‘sish yoki AI xulosasi emas.</p></div>}</div>
    <div className="flex flex-wrap items-end gap-3"><button type="button" disabled={busy} className="rounded border border-yellow-400/50 px-3 py-2 text-yellow-300 disabled:opacity-50" onClick={list}>Ochiq videolarni ko‘rsatish</button>{videos.length>0 && <label>Video <select className="field-input mt-1 block max-w-xs" disabled={busy} value={videos.some(v=>v.id===input)?input:''} onChange={e=>{setInput(e.target.value);clear();}}><option value="">Tanlang</option>{videos.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>}</div>
    <div className="flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1">Video ID yoki YouTube havolasi <input className="field-input mt-1 block w-full" disabled={busy} value={input} onChange={e=>{setInput(e.target.value);clear();}} placeholder="YouTube video ID yoki havola" /></label><button type="button" disabled={busy || !input} className="rounded bg-yellow-400 px-4 py-2 font-semibold text-black disabled:opacity-50" onClick={load}>{busy?'Kutilmoqda…':'Retentionni olish'}</button></div>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {report && curve.length>0 && <div className="space-y-4 border-t border-white/10 pt-4">
      <div><h3 className="font-bold text-white">{report.title}</h3><p className="text-xs text-gray-400">{report.startDate} – {report.endDate} · {retentionTime(report.durationSeconds)} · YouTube Analytics</p></div>
      <div className="rounded-lg bg-black/25 p-3"><div className="flex justify-between text-xs text-gray-400"><span>Tomosha nisbati: {(max*100).toFixed(0)}%</span><span>0%</span></div><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Video davomiyligi bo‘yicha audience watch ratio grafigi" className="mt-2 h-48 w-full overflow-visible"><line x1="0" x2="100" y1="100" y2="100" stroke="#6b7280" strokeWidth="0.5"/><polyline points={chart} fill="none" stroke="#facc15" strokeWidth="1" vectorEffect="non-scaling-stroke"/>{drops.map((d,i)=><line key={i} x1={d.from/report.durationSeconds*100} x2={d.to/report.durationSeconds*100} y1="98" y2="98" stroke="#f87171" strokeWidth="2" vectorEffect="non-scaling-stroke"/>)}</svg><div className="mt-2 flex justify-between text-xs text-gray-400"><span>0:00</span><span>{retentionTime(report.durationSeconds)}</span></div></div>
      <p className="text-xs text-gray-400">Bu audience watch ratio: takror ko‘rishlar sabab 100% dan oshishi mumkin. Qizil joylar qo‘shni nuqtalardagi nisbatan keskin pasayish; farq foiz punktida, ketgan odamlar soni emas. Yetarli ma’lumot bo‘lmasa grafikka nuqtalar qaytmasligi mumkin.</p>
      <label className="block">Ixtiyoriy: vaqt belgili SRT yoki WebVTT transkriptni joylang <textarea className="field-input mt-1 block min-h-24 w-full" maxLength={200000} disabled={busy} value={transcript} onChange={e=>{setTranscript(e.target.value);setAi(null);}} placeholder="00:00:05,000 --> 00:00:08,000&#10;Matn..." /></label><p className="text-xs text-gray-400">Transkript avtomatik yuklanmaydi; brauzerda vaqtga moslanadi. {transcript ? lines.length ? `${lines.length} ta vaqt belgisi topildi.` : 'Vaqt belgisi topilmadi.' : 'Transkript bo‘lmasa sabab noma’lum.'}</p>
      <h4 className="font-semibold text-white">Keskin pasayish nuqtalari</h4>{drops.length ? <ol className="space-y-2">{drops.map((d,i)=><li key={i} className="rounded border border-red-400/20 p-2"><span className="text-red-300">{retentionTime(d.from)} – {retentionTime(d.to)}: −{d.lossPoints} foiz punkt</span>{d.excerpt && <p className="mt-1 text-gray-300">Transkript: {d.excerpt}</p>}</li>)}</ol> : <p>Aniq keskin pasayish topilmadi; bu videoda muammo yo‘qligini isbotlamaydi.</p>}
      <button type="button" disabled={busy || !drops.length} onClick={explain} className="rounded border border-yellow-400/50 px-3 py-2 text-yellow-300 disabled:opacity-50">AI taxminini alohida so‘rash</button><p className="text-xs text-gray-400">Faqat rozilikdan keyin video nomi, pasayish joylari va mos transkript parchalari Pollinations’ga yuboriladi. AI taxmini sababni isbotlamaydi.</p>
      {ai && <div className="rounded border border-yellow-400/20 p-3"><strong>AI taxmini (tekshirilmagan)</strong><p className="mt-1">{ai.verdict}</p><ul className="mt-2 list-disc pl-5">{ai.fixes.map((fix,i)=><li key={i}>{fix}</li>)}</ul></div>}
    </div>}
  </section>;
}
