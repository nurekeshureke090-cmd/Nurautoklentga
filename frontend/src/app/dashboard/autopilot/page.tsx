'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Clock3, Monitor, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';

type Schedule = { id: string; title: string; runAt: number; repeat: 'once'|'daily'|'weekly'; enabled: boolean; lastTriggeredAt?: number };
type ExtMessage = { source: string; type: string; requestId?: string; version?: string; schedules?: Schedule[]; schedule?: Schedule; error?: string };

const PAGE_SOURCE = 'nurauto';
const makeId = () => `ap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
const formatDate = (n: number) => new Date(n).toLocaleString();

export default function AutoPilotPage() {
  const [connected, setConnected] = useState(false);
  const [version, setVersion] = useState('');
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [title, setTitle] = useState('YouTube video');
  const [when, setWhen] = useState('');
  const [repeat, setRepeat] = useState<'once'|'daily'|'weekly'>('once');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const send = useCallback((payload: Record<string, unknown>) => {
    window.postMessage({ source: PAGE_SOURCE, ...payload }, window.location.origin);
  }, []);

  const refresh = useCallback(() => {
    send({ type: 'AUTOPILOT_LIST', requestId: makeId() });
  }, [send]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<ExtMessage>) => {
      if (event.source !== window || event.data?.source !== 'nurauto-ext') return;
      const msg = event.data;
      if (msg.type === 'READY' || msg.type === 'PONG') {
        setConnected(true);
        if (msg.version) setVersion(msg.version);
        refresh();
      }
      if (msg.type === 'DISCONNECTED') setConnected(false);
      if (msg.type === 'AUTOPILOT_LIST_RESULT' || msg.type === 'AUTOPILOT_SAVED') {
        const list = msg.schedules || [];
        setSchedules(list);
        const scheduledId = new URLSearchParams(window.location.search).get('scheduled');
        const due = scheduledId ? list.find(item => item.id === scheduledId) : undefined;
        if (due?.lastTriggeredAt) setNotice(`Jadval ishga tushish vaqtiga yetdi: ${due.title} · ${formatDate(due.lastTriggeredAt)}. Hozircha worker uyg‘otish signali qayd etildi.`);
      }
      if (msg.type === 'AUTOPILOT_ERROR') setError(msg.error || 'AutoPilot xatosi');
      if (msg.type === 'AUTOPILOT_DUE') setNotice(`Jadval vaqti keldi: ${msg.schedule?.title || 'video'} — ${formatDate(Date.now())}. AutoPilot ishga tushish signali qabul qilindi.`);
    };
    window.addEventListener('message', onMessage);
    send({ type: 'PING' });
    refresh();
    return () => window.removeEventListener('message', onMessage);
  }, [refresh, send]);

  const sorted = useMemo(() => [...schedules].sort((a,b) => a.runAt-b.runAt), [schedules]);

  const save = () => {
    setError('');
    setNotice('');
    const runAt = new Date(when).getTime();
    if (!Number.isFinite(runAt) || runAt <= Date.now()) { setError('Kelajakdagi vaqtni tanlang.'); return; }
    send({ type: 'AUTOPILOT_SAVE', requestId: makeId(), schedule: { id: makeId(), title, runAt, repeat } });
  };

  const remove = (id: string) => send({ type: 'AUTOPILOT_DELETE', requestId: makeId(), id });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">LOCAL BROWSER WORKER</p>
          <h1 className="mt-2 text-3xl font-black text-white">AutoPilot</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">Vazifalar doimiy yoqilgan kompyuteringizdagi Chrome kengaytmasida rejalashtiriladi.</p>
        </div>
        <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${connected ? 'border-emerald-400/20 text-emerald-300' : 'border-amber-400/20 text-amber-300'}`}>
          {connected ? <Wifi size={15}/> : <WifiOff size={15}/>}
          {connected ? `Worker ulangan · v${version}` : 'Chrome kengaytmasi ulanmagan'}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center gap-2 text-white"><CalendarClock size={18}/><h2 className="font-bold">Yangi jadval</h2></div>
        <label className="block text-xs text-[var(--text-secondary)]">Vazifa nomi
          <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white"/>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-[var(--text-secondary)]">Boshlanish vaqti
            <input type="datetime-local" value={when} onChange={e=>setWhen(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white"/>
          </label>
          <label className="block text-xs text-[var(--text-secondary)]">Takrorlanish
            <select value={repeat} onChange={e=>setRepeat(e.target.value as typeof repeat)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white">
              <option value="once">Bir marta</option><option value="daily">Har kuni</option><option value="weekly">Har hafta</option>
            </select>
          </label>
        </div>
        <button disabled={!connected} onClick={save} className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40">Jadvalni saqlash</button>
        {error && <p className="text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3 text-sm text-cyan-200">{notice}</p>}
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-white">Rejalashtirilgan vazifalar</h2>
          <button onClick={refresh} className="btn btn-ghost btn-sm"><RefreshCw size={14}/> Yangilash</button>
        </div>
        {!connected && <p className="text-sm text-amber-300">Chrome kengaytmasini yoqing va sahifani qayta yuklang.</p>}
        {sorted.length === 0 ? <p className="text-sm text-[var(--text-tertiary)]">Hozircha jadval yo‘q.</p> : sorted.map(item => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.07] p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 flex items-center gap-2 text-xs text-[var(--text-tertiary)]"><Clock3 size={13}/>{formatDate(item.runAt)} · {item.repeat === 'once' ? 'Bir marta' : item.repeat === 'daily' ? 'Har kuni' : 'Har hafta'}</p>
              {item.lastTriggeredAt && <p className="mt-1 text-[11px] text-emerald-300">Oxirgi signal: {formatDate(item.lastTriggeredAt)}</p>}
            </div>
            <button onClick={()=>remove(item.id)} className="btn btn-ghost btn-sm text-red-300"><Trash2 size={14}/> O‘chirish</button>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-100">
        <div className="flex items-center gap-2 font-bold"><Monitor size={16}/> Muhim cheklov</div>
        <p className="mt-2 text-xs leading-5">Bu bosqichda Chrome kengaytmasi jadvalni kompyuterda saqlaydi va belgilangan vaqtda AutoPilot sahifasini uyg‘otadi. To‘liq avtomatik video ishlab chiqarish, montaj va YouTube upload zanjiri hali bu jadvalga ulanmagan. Kompyuter, Chrome va internet ishlashi kerak; Google qayta autentifikatsiya so‘rasa, vazifa to‘xtaydi.</p>
      </div>
    </div>
  );
}
