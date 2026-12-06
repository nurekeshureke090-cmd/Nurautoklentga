'use client';
import {useState} from 'react';
import {useSettings} from '@/context/SettingsContext';
import {getAccessToken} from '@/lib/security';
import {sanitizeCloudSnapshot, type CloudSnapshot} from '@/lib/cloud-backup-data';
import {listStudioWorks,loadStudioWork,restoreStudioWorkIfMissing,newStudioWork, type StudioWork} from '@/lib/unified-studio';
import type { Project } from '@/lib/projects';

type Backup={backupId:string;createdAt:string};
function readLocal(key:string, fallback:unknown):unknown {
  const raw=localStorage.getItem(key);
  if(!raw) return fallback;
  try{return JSON.parse(raw);}catch{throw new Error('Mahalliy ma’lumot o‘qilmadi. Hech narsa o‘zgartirilmadi.');}
}
async function request(method:'GET'|'POST', suffix='', body?:CloudSnapshot):Promise<any> {
  const token=getAccessToken();if(!token) throw new Error('Avval shaxsiy hisobingizga kiring. Mehmon hisobi ishlamaydi.');
  const response=await fetch(`/api/cloud-backup${suffix}`,{method,cache:'no-store',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json().catch(()=>null);
  if(!response.ok) throw new Error(result?.error || 'Bulut nusxasi olinmadi.');
  return result;
}

export default function CloudBackup() {
  const {mergeCloudSettings}=useSettings();
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[backups,setBackups]=useState<Backup[]>([]);
  const perform=async(fn:()=>Promise<void>)=>{setMessage('');setBusy(true);try{await fn();}catch(e){setMessage(e instanceof Error?e.message:'So‘rov bajarilmadi.');}finally{setBusy(false);}};
  const list=async()=>{const data=await request('GET');if(!Array.isArray(data.backups))throw new Error('Nusxalar ro‘yxati olinmadi.');setBackups(data.backups);};
  const save=()=>void perform(async()=>{
    if(!window.confirm('Ulanish kalitlari, matnli loyihalar va sozlamalarning nusxasi shifrlanib MongoDB’ga yuboriladi. Rasm, video va ovoz fayllari yuborilmaydi. Davom etilsinmi?')) return;
    const settings=readLocal('nurauto_settings_v1',{}),projects=readLocal('nurauto_projects_v1',[]);
    if(!Array.isArray(projects) || !settings || typeof settings!=='object') throw new Error('Mahalliy ma’lumot noto‘g‘ri. Nusxa yuborilmadi.');
    const summaries=await listStudioWorks();const works=[];
    for(const item of summaries){const work=await loadStudioWork(item.id);if(!work)throw new Error('Ishni o‘qib bo‘lmadi. Nusxa yuborilmadi.');works.push(work);}
    const keys=(settings as {apiKeys?:Record<string,unknown>}).apiKeys;
    if (!projects.length && !works.length && (!keys || !Object.values(keys).some(v=>typeof v==='string' && v.trim()))) throw new Error('Bu brauzerda saqlangan ish yoki ulanish kaliti topilmadi. Bo‘sh nusxa yaratilmadi.');
    const snapshot=sanitizeCloudSnapshot({version:1,settings,projects,works});
    if(new Blob([JSON.stringify(snapshot)]).size>1_000_000) throw new Error('Matnli nusxa 1 MB dan katta; yuborilmadi.');
    await request('POST','',snapshot);await list();setMessage('Matnli nusxa saqlandi. Rasm, ovoz va video fayllar kiritilmagan.');
  });
  const restore=(backup:Backup)=>void perform(async()=>{
    if(!window.confirm('Nusxadan faqat yetishmayotgan kalitlar, loyihalar va ishlar qo‘shiladi; mavjudlari almashtirilmaydi. Rasm, video va ovozlar tiklanmaydi. Davom etilsinmi?'))return;
    const result=await request('GET',`?id=${encodeURIComponent(backup.backupId)}`);
    const snapshot=sanitizeCloudSnapshot(result.snapshot);
    const local=readLocal('nurauto_projects_v1',[]);if(!Array.isArray(local)) throw new Error('Mahalliy loyihalar o‘qilmadi.');
    const existing=await listStudioWorks();const ids=new Set(existing.map(w=>w.id));
    const projectIds=new Set(local.filter(p=>p && typeof p.id==='string').map(p=>p.id));
    const newProjects=snapshot.projects.filter(p=>!projectIds.has(p.id as string) && typeof p.title==='string') as unknown as Project[];
    let count=0;
    for(const record of snapshot.works){
      if(typeof record.id!=='string' || ids.has(record.id)) continue;
      const initial=newStudioWork(record.id,{language:'en',voice:'en-US-AriaNeural',rate:0,pitch:0,volume:0},'');
      const restored={...initial,...record,id:record.id,media:[],audioParts:[],image:undefined,voiceover:undefined} as StudioWork;
      if(await restoreStudioWorkIfMissing(restored)) count++;ids.add(record.id);
    }
    // Only write if projects were actually added; never replace an existing project.
    if(newProjects.length) { try {localStorage.setItem('nurauto_projects_v1',JSON.stringify([...local,...newProjects]));} catch {throw new Error('Ba’zi Studio ishlari tiklangan bo‘lishi mumkin, lekin loyihalar brauzerga yozilmadi. Mahalliy xotirani tekshiring.');} }
    mergeCloudSettings(snapshot.settings);
    setMessage(`${count} ta Studio ishi va ${newProjects.length} ta loyiha qo‘shildi; mavjudlari saqlandi. Kerakli kalitlar bo‘sh maydonlarga qo‘shildi. Rasm/ovoz tiklanmaydi.`);
  });
  return <section className="mb-4 space-y-3 rounded-xl border border-yellow-400/20 bg-white/[0.03] p-4 text-sm text-gray-300">
    <h3 className="font-bold text-white">MongoDB: shaxsiy zaxira nusxasi</h3>
    <p>Ulanish sozlamalari va loyihalarning matnli nusxasi. Rasm, video, ovoz fayllari va serverdagi Composio kalitlari kiritilmaydi. Shaxsiy Google hisobi kerak; mehmon hisobi ishlamaydi.</p>
    <p className="text-xs text-gray-400">Nusxa faqat tugmani bosib tasdiqlaganda yuboriladi, avtomatik sinxronlash emas. Internet yoki baza ishlamasa mahalliy ishlar o‘zgarmaydi.</p>
    <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={save} className="rounded bg-yellow-400 px-3 py-2 font-bold text-black disabled:opacity-50">Nusxani bulutga saqlash</button><button type="button" disabled={busy} onClick={()=>void perform(list)} className="rounded border border-white/20 px-3 py-2 disabled:opacity-50">Nusxalarni ko‘rish</button></div>
    {message && <p role="status" className="text-yellow-200">{message}</p>}
    {backups.length>0 && <ul className="space-y-2">{backups.map(b=><li key={b.backupId} className="flex flex-wrap items-center gap-3"><span>{new Date(b.createdAt).toLocaleString()}</span><button type="button" className="text-yellow-300 underline disabled:opacity-50" disabled={busy} onClick={()=>restore(b)}>Yetishmayotganlarini tiklash</button></li>)}</ul>}
  </section>;
}
