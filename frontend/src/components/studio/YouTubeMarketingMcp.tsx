'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { callMarketingMcp, type MarketingTool } from '@/lib/youtube/marketing-mcp';
import { googleClientId, startGoogleOAuth } from '@/lib/youtube/oauth';
import { setYouTubeConnected } from '@/lib/api';

const choices: { tool: MarketingTool; label: string; detail: string }[] = [
  { tool: 'get_channel_overview', label: 'Kanal', detail: 'kanal statistikasi' },
  { tool: 'get_all_videos', label: 'Videolar', detail: 'so‘nggi videolar' },
  { tool: 'get_analytics_over_time', label: '30 kunlik statistika', detail: '30 kunlik yopiq analitika' },
  { tool: 'get_top_videos_analytics', label: 'Eng yaxshi videolar', detail: 'eng yaxshi videolar bo‘yicha yopiq analitika' },
  { tool: 'get_traffic_sources', label: 'Trafik manbalari', detail: 'yopiq trafik manbalari' },
  { tool: 'get_audience_demographics', label: 'Auditoriya', detail: 'yopiq auditoriya demografiyasi' },
  { tool: 'analyze_and_suggest_topics', label: 'G‘oyalar uchun ma’lumot', detail: 'kanal, videolar va 90 kunlik yopiq analitika' },
];

const labels: Record<string, string> = { id: 'ID', title: 'Nomi', viewCount: 'Ko‘rishlar', subscriberCount: 'Obunachilar', videoCount: 'Videolar', likeCount: 'Layklar', commentCount: 'Izohlar', publishedAt: 'Sana', description: 'Tavsif', period: 'Davr', topCountries: 'Mamlakatlar', deviceTypes: 'Qurilmalar', ageDemographics: 'Yosh va jins', channel_summary: 'Kanal', top_videos_by_views: 'Videolar', analytics_top_performers: 'Eng yaxshi videolar', analysis_note: 'Izoh', rows: 'Ma’lumotlar' };
const label = (key: string) => labels[key] ?? key;
const cell = (value: unknown) => value == null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
function Results({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (depth > 4) return null;
  if (Array.isArray(value)) {
    if (!value.length) return <p className="text-xs text-gray-400">Ma’lumot yo‘q.</p>;
    const objects = value.filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v));
    if (objects.length === value.length) {
      const keys = [...new Set(objects.flatMap(v => Object.keys(v)))].filter(k => !['description', 'thumbnail', 'tags'].includes(k)).slice(0, 9);
      return <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr>{keys.map(k => <th key={k} className="border-b border-white/10 p-2">{label(k)}</th>)}</tr></thead><tbody>{objects.map((row, i) => <tr key={i}>{keys.map(k => <td key={k} className="border-b border-white/5 p-2">{cell(row[k])}</td>)}</tr>)}</tbody></table></div>;
    }
    return <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><tbody>{value.map((row, i) => <tr key={i}>{(Array.isArray(row) ? row : [row]).map((v, j) => <td key={j} className="border-b border-white/5 p-2">{cell(v)}</td>)}</tr>)}</tbody></table></div>;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.rows)) {
      const headers = Array.isArray(record.columnHeaders) ? record.columnHeaders : Array.isArray(record.headers) ? record.headers : [];
      return <div className="space-y-2">{typeof record.period === 'string' && <p className="text-xs text-gray-400">{record.period}</p>}<div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr>{headers.map((h, i) => <th key={i} className="border-b border-white/10 p-2">{label(typeof h === 'object' && h && 'name' in h ? String(h.name) : String(h))}</th>)}</tr></thead><tbody>{record.rows.map((row, i) => <tr key={i}>{(Array.isArray(row) ? row : [row]).map((v, j) => <td key={j} className="border-b border-white/5 p-2">{cell(v)}</td>)}</tr>)}</tbody></table>{record.rows.length === 0 && <p className="p-2 text-xs text-gray-400">Bu davr uchun ma’lumot yo‘q.</p>}</div></div>;
    }
    return <dl className="space-y-2 text-xs">{Object.entries(record).filter(([k]) => !['description', 'thumbnail', 'analysis_note'].includes(k)).map(([k, v]) => <div key={k}><dt className="font-semibold text-gray-400">{label(k)}</dt><dd className="mt-1 text-gray-200">{typeof v === 'object' && v !== null ? <Results value={v} depth={depth + 1}/> : cell(v)}</dd></div>)}</dl>;
  }
  return <p className="text-xs">{cell(value)}</p>;
}

export default function YouTubeMarketingMcp() {
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const clear = () => { pending.current?.abort(); pending.current = null; setBusy(false); setData(null); setSelected(''); setError(''); };
    window.addEventListener('nurauto-youtube-change', clear);
    window.addEventListener('storage', clear);
    return () => { window.removeEventListener('nurauto-youtube-change', clear); window.removeEventListener('storage', clear); pending.current?.abort(); };
  }, []);
  const run = async (choice: typeof choices[number]) => {
    if (busy || pending.current) return;
    if (!window.confirm(`YouTube MCP ${choice.detail}ni Google’dan oladi va shu sayt serveriga yuboradi. Natija ushbu sahifada ko‘rsatiladi; AI’ga yuborilmaydi. Davom etilsinmi?`)) return;
    setError(''); setData(null); setSelected(choice.label); setBusy(true);
    const controller = new AbortController(); pending.current = controller;
    try { const result = await callMarketingMcp(choice.tool, controller.signal); if (!controller.signal.aborted) setData(result); }
    catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'MCP xatosi.'); }
    finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  };
  const connect = () => {
    const id = googleClientId();
    if (!id) { setError('Google Client ID sozlanmagan. YouTube bo‘limidagi ulanish sozlamalarini to‘ldiring.'); return; }
    try { setYouTubeConnected(true); if (!startGoogleOAuth(id)) setError('Google ulanishini boshlab bo‘lmadi.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Google ulanishini boshlab bo‘lmadi.'); }
  };
  return <section className="rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6 space-y-3">
    <div><p className="text-xs font-bold text-yellow-400">YOUTUBE MARKETING MCP · FAQAT O‘QISH</p><h2 className="mt-1 text-lg font-bold text-white">Kanal tahlili</h2></div>
    <p className="text-sm text-gray-300">Bu tugmalar o‘rnatilgan MCP serverining YouTube vositalarini ishlatadi. Yopiq tahlillar uchun Google ruxsati va YouTube Analytics API kerak. Hech qanday video, izoh yoki miniatyura o‘zgartirilmaydi.</p>
    <div className="flex flex-wrap gap-2">{choices.map(c => <button key={c.tool} type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run(c)}>{c.label}</button>)}</div>
    <p className="text-xs text-gray-400">MCP Google’ning brauzer ruxsatidan foydalanadi. Server orqali ulangan bo‘lsangiz yoki ruxsat tugagan bo‘lsa, qayta ulash kerak. Ruxsat faqat o‘qish uchun so‘raladi.</p>
    <button type="button" className="text-xs text-yellow-300 underline" disabled={busy} onClick={connect}>MCP uchun Google bilan ulash</button>{' · '}<Link className="text-xs text-yellow-300 underline" href="/dashboard/youtube">YouTube sozlamalari</Link>
    {busy && <p role="status" className="text-sm text-yellow-200">{selected} olinmoqda…</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {data !== null && <details open className="text-sm text-gray-300"><summary className="cursor-pointer text-yellow-200">{selected} · MCP natijasi</summary><div className="mt-3 rounded-lg bg-black/40 p-3"><Results value={data}/></div><details className="mt-2 text-xs"><summary className="cursor-pointer text-gray-400">Texnik natijani ko‘rish</summary><pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(data, null, 2)}</pre></details></details>}
  </section>;
}
