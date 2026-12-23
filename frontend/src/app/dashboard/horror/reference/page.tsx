'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { approveReferenceScript, attachReferenceAudio, newReferenceProject, parseReferenceIdeas, referenceIdeasPrompt, referenceScriptPrompt, selectReferenceIdea, type ReferenceIdea, type ReferenceLanguage, type ReferenceProfile, type ReferenceProject } from '@/lib/horror2d/reference-workflow';
import { listReferenceProjects, loadReferenceAudio, saveReferenceProject } from '@/lib/horror2d/reference-store';
import { approveReferenceStoryboard, parseReferenceStoryboard, referenceStoryboardPrompt, type ReferenceStoryboardShot } from '@/lib/horror2d/reference-storyboard';
import { createHorrorTextAI, type HorrorAiMode } from '@/lib/horror2d/text-ai';
import { generateReferenceStoryboardDraft, referenceStoryboardRequestCount } from '@/lib/horror2d/reference-ai-storyboard';

const panel = 'space-y-3 rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6';
const input = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';

async function audioDuration(file: File): Promise<number> {
  const ctx = new AudioContext();
  try { return (await ctx.decodeAudioData(await file.arrayBuffer())).duration; }
  finally { void ctx.close(); }
}

export default function ReferenceHorrorPage() {
  const [projects, setProjects] = useState<ReferenceProject[]>([]);
  const [work, setWork] = useState<ReferenceProject | null>(null);
  const [profile, setProfile] = useState<ReferenceProfile | ''>('');
  const [language, setLanguage] = useState<ReferenceLanguage | ''>('');
  const [duration, setDuration] = useState('');
  const [ideasText, setIdeasText] = useState('');
  const [aiMode, setAiMode] = useState<HorrorAiMode>('server');
  const aiAbort = useRef<AbortController | null>(null);
  const [ideas, setIdeas] = useState<ReferenceIdea[]>([]);
  const [ownTitle, setOwnTitle] = useState('');
  const [script, setScript] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [storyboardText, setStoryboardText] = useState('');
  const [storyboardPreview, setStoryboardPreview] = useState<ReferenceStoryboardShot[]>([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const lock = useRef(false);
  const refresh = useCallback(async () => { setProjects(await listReferenceProjects()); }, []);
  useEffect(() => { void refresh().catch(() => setError('Brauzer xotirasi ochilmadi. Mavjud ishlar o‘zgartirilmagan.')).finally(() => setReady(true)); }, [refresh]);
  useEffect(() => {
    let alive = true; let url = '';
    setAudioUrl('');
    if (work?.audio?.key) void loadReferenceAudio(work.audio.key).then(blob => {
      if (alive && blob) { url = URL.createObjectURL(blob); setAudioUrl(url); }
      else if (alive) setError('Saqlangan audio topilmadi. Eski fayllarni o‘chirmang.');
    }).catch(() => { if (alive) setError('Saqlangan audioni ochib bo‘lmadi.'); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [work?.audio?.key]);
  useEffect(() => {
    if (!(ideasText.trim() || ownTitle.trim() || storyboardText.trim() || (work?.stage === 'script' && script.trim()))) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ideasText, ownTitle, script, storyboardText, work?.stage]);
  const ideasPrompt = useMemo(() => work ? referenceIdeasPrompt(work) : '', [work]);
  const scriptPrompt = useMemo(() => work?.stage === 'script' ? referenceScriptPrompt(work) : '', [work]);
  const storyboardPrompt = useMemo(() => work?.stage === 'visual-pending' && work.audio && work.script && work.idea ? referenceStoryboardPrompt(work) : '', [work]);
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setInfo('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Ish tugamadi.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const showWork = (p: ReferenceProject | null) => { if ((ideasText.trim() || ownTitle.trim() || storyboardText.trim() || (work?.stage === 'script' && script.trim())) && !window.confirm('Tasdiqlanmagan matn faqat sahifada turibdi. Ishni almashtirsangiz u yo‘qoladi. Davom etilsinmi?')) return; setWork(p); setIdeas([]); setIdeasText(''); setScript(''); setOwnTitle(''); setStoryboardText(''); setStoryboardPreview([]); setError(''); setInfo(''); };
  const persist = async (next: ReferenceProject, prior: number | null, audio?: Blob) => {
    await saveReferenceProject(next, prior, audio); setWork(next);
    try { await refresh(); } catch { setInfo('Ish saqlandi, lekin ro‘yxat yangilanmadi.'); }
  };
  const copy = (text: string) => void run(async () => { await navigator.clipboard.writeText(text); setInfo('Matn nusxalandi.'); });
  const generateDraft = (kind: 'ideas' | 'script') => {
    if (!work || busy) return;
    const current = kind === 'ideas' ? ideasText : script;
    if (current.trim() && !window.confirm('Yangi javob muvaffaqiyatli tayyorlansa, shu sahifadagi tasdiqlanmagan matn almashtiriladi. Davom etilsinmi?')) return;
    if (aiMode === 'server' && !window.confirm('Mavzu va so‘rov Server AI xizmatiga yuboriladi. 2D’dagi kabi sozlangan AI ishlamasa, server Groq, boshqa sozlangan xizmat yoki Pollinations zaxirasini ishlatishi mumkin. Kvota yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    void run(async () => {
      const controller = new AbortController(); aiAbort.current = controller;
      try {
        const provider = createHorrorTextAI(aiMode, setInfo);
        const prompt = kind === 'ideas' ? ideasPrompt : scriptPrompt;
        const tokens = kind === 'ideas' ? 2600 : Math.min(7000, Math.max(1200, Math.ceil(work.durationSec * 6)));
        const output = await provider.text(prompt, tokens, controller.signal);
        if (controller.signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
        if (kind === 'ideas') {
          const valid = parseReferenceIdeas(output);
          setIdeasText(output); setIdeas(valid);
          setInfo('G‘oyalar tayyor. Tanlashdan oldin tekshiring.');
        } else {
          const value = output.trim();
          if (value.length < 30 || value.length > 50000) throw new Error('AI yaroqli ssenariy qaytarmadi; avvalgi matn o‘zgarmadi.');
          setScript(value);
          const estimate = Math.round(value.split(/\s+/u).filter(Boolean).length / 122 * 60);
          setInfo(`Ssenariy qoralamasi tayyor (~${estimate} soniya). Tanlangan vaqt ${work.durationSec} soniya; ovoz davomiyligi farq qilishi mumkin. Tekshirib, kerak bo‘lsa tahrirlang.`);
        }
      } finally { if (aiAbort.current === controller) aiAbort.current = null; }
    });
  };
  const generateStoryboard = () => {
    if (!work || !work.audio || work.storyboard || busy) return;
    if (storyboardText.trim() && !window.confirm('Yangi reja muvaffaqiyatli tayyorlansa, tasdiqlanmagan JSON almashtiriladi. Davom etilsinmi?')) return;
    const count = referenceStoryboardRequestCount(work.audio.durationSec);
    if (!window.confirm(`${count} ta AI so‘rovi yuboriladi. Ssenariy va audio vaqtiga moslik taxminiy, natija qo‘lda tekshirilishi kerak.${aiMode === 'server' ? ' Matn va oldingi joy tavsifi server AI xizmatiga yuboriladi; limit yoki xarajat bo‘lishi mumkin.' : ' WebLLM GPU talab qiladi va sekin ishlashi mumkin.'} Davom etilsinmi?`)) return;
    void run(async () => {
      const controller = new AbortController(); aiAbort.current = controller;
      try {
        const draft = await generateReferenceStoryboardDraft(work, createHorrorTextAI(aiMode, setInfo), controller.signal, (done,total) => setInfo(`Kadr rejasi: ${done}/${total} bo‘lak…`));
        if (controller.signal.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
        setStoryboardText(JSON.stringify(draft, null, 2)); setStoryboardPreview(draft);
        setInfo('AI kadr rejasi qoralamasi tayyor. Hikoya, joylar va audio vaqtini tekshirib, o‘zingiz tasdiqlang.');
      } finally { if (aiAbort.current === controller) aiAbort.current = null; }
    });
  };
  const create = () => void run(async () => {
    if (!profile || !language || !duration.trim()) throw new Error('Format, til va davomiylikni tanlang.');
    const next = newReferenceProject(crypto.randomUUID(), profile, language, Number(duration));
    await persist(next, null); setInfo('Alohida yangi ish yaratildi.');
  });
  const pick = (idea: ReferenceIdea) => {
    if (!work || !window.confirm(`“${idea.title}” mavzusini tanlaysizmi? Boshqa mavzu uchun alohida yangi ish ochiladi.`)) return;
    void run(async () => { await persist(selectReferenceIdea(work, idea), work.revision); setIdeas([]); setIdeasText(''); setOwnTitle(''); setInfo('G‘oya saqlandi.'); });
  };
  const approve = () => {
    if (!work || !window.confirm('Ssenariyni tekshirib tasdiqlaysizmi? Keyingi qadam ovoz yuklash. Boshqa ssenariy uchun yangi ish ochiladi.')) return;
    void run(async () => { await persist(approveReferenceScript(work, script), work.revision); setScript(''); setInfo('Ssenariy tasdiqlandi va saqlandi.'); });
  };
  const upload = (file: File | undefined) => {
    if (!file || !work) return;
    void run(async () => {
      if (!file.type.startsWith('audio/') || file.size <= 0 || file.size > 50 * 1024 * 1024) throw new Error('Audio fayl tanlang (50 MB gacha).');
      const seconds = await audioDuration(file);
      const metadata = { key: crypto.randomUUID(), filename: file.name.slice(0, 200), mime: file.type, durationSec: seconds, size: file.size };
      const next = attachReferenceAudio(work, metadata);
      await persist(next, work.revision, file); setInfo('Ovoz alohida saqlandi; hech qaysi tashqi xizmatga yuborilmadi.');
    });
  };
  return <div className="mx-auto max-w-4xl space-y-5 pb-16">
    <header><Link href="/dashboard/horror" className="text-sm text-yellow-300 underline">← Oldingi Horror Studio</Link><h1 className="mt-3 text-2xl font-bold text-white">Horror Story · yangi ish jarayoni</h1><p className="mt-2 text-sm text-gray-300">Bu alohida tajriba: eski loyihalaringizga tegmaydi va Flow ishlatmaydi.</p></header>
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-100"><strong>Hozircha birinchi bosqich:</strong> Server AI yoki WebLLM bilan g‘oya va ssenariy qoralamasini yaratish, qo‘lda tekshirish va audio saqlash mumkin. Namunadagi sifatli qahramonlar, ovozga sinxron 3–5 soniyalik namuna va to‘liq video hali tayyor emas; bu yerda slayd-shou ularga almashtirilmaydi.</div>
    {busy && aiAbort.current && <button type="button" className="btn btn-secondary btn-sm" onClick={() => aiAbort.current?.abort()}>AI’ni bekor qilish</button>}
    {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}{info && <p role="status" className="text-sm text-emerald-300">{info}</p>}
    <section className={panel}><h2 className="font-bold text-white">Saqlangan yangi ishlar</h2><div className="flex flex-wrap gap-2">{projects.map(p => <button key={p.id} className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={() => showWork(p)}>{p.idea?.title || 'Yangi mavzu'} · {p.profile === 'vertical' ? '9:16' : '16:9'}</button>)}<button className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={() => showWork(null)}>+ Yangi ish</button></div></section>
    {!work && <section className={panel}><h2 className="font-bold text-white">01 · Yangi ish sozlamalari</h2><div className="grid gap-3 sm:grid-cols-3">
      <label className="text-xs text-gray-300">Format<select className={input} value={profile} onChange={e => setProfile(e.target.value as ReferenceProfile | '')}><option value="">Tanlang</option><option value="landscape">16:9 video</option><option value="vertical">9:16 Shorts</option></select></label>
      <label className="text-xs text-gray-300">Hikoya tili<select className={input} value={language} onChange={e => setLanguage(e.target.value as ReferenceLanguage | '')}><option value="">Tanlang</option><option value="en">English</option><option value="hi">Hindi</option><option value="uz">O‘zbekcha</option></select></label>
      <label className="text-xs text-gray-300">Davomiylik (soniya)<input className={input} type="number" value={duration} onChange={e => setDuration(e.target.value)} placeholder={profile === 'vertical' ? '40–120' : '60–7200'}/></label>
    </div><button type="button" className="btn btn-primary" disabled={busy || !ready} onClick={create}>Alohida ish yaratish</button></section>}
    {work && <section className={panel}><h2 className="font-bold text-white">Ish: {work.idea?.title || 'mavzu tanlanmagan'}</h2><p className="text-xs text-gray-300">{work.profile === 'vertical' ? '9:16 · Shorts · subtitr rejalashtirilgan' : '16:9 · gorizontal · subtitrsiz rejalashtirilgan'} · {work.language.toUpperCase()} · {work.durationSec} soniya</p></section>}
    {work && (work.stage === 'ideas' || work.stage === 'script' || (work.stage === 'visual-pending' && !work.storyboard)) && <section className={panel}><label className="block text-xs text-gray-300">Hikoya uchun AI<select className={input} value={aiMode} disabled={busy} onChange={e => setAiMode(e.target.value as HorrorAiMode)}><option value="server">Server AI (2D serveridagi zaxiralar bilan)</option><option value="local">WebLLM — brauzerda (tajriba)</option></select></label><p className="text-xs text-gray-400">{aiMode === 'local' ? 'WebLLM uchun mos GPU va WebGPU kerak; uzun matnlar to‘liq chiqmasligi mumkin. Serverga avtomatik o‘tilmaydi.' : 'Server AI 2D serveridagi kabi zaxiralardan foydalanadi: sozlangan xizmat bo‘lmasa yoki ishlamasa, Groq, boshqa sozlangan xizmat yoki Pollinations zaxirasi ishlatilishi mumkin. Bu xizmatlar ham ishlashi kafolatlanmaydi.'} Tanlangan davomiylik kafolatlanmaydi; natijani tekshiring.</p></section>}
    {work?.stage === 'ideas' && <section className={panel}><h2 className="font-bold text-white">02 · G‘oyani tanlang</h2><p className="text-sm text-gray-300">Tanlangan AI bilan g‘oyalar yarating yoki so‘rovni qo‘lda ishlating. G‘oya ommalashishi kafolatlanmaydi.</p><button type="button" className="btn btn-primary" disabled={busy} onClick={() => generateDraft('ideas')}>AI bilan g‘oyalar yaratish</button><textarea className={`${input} min-h-36`} readOnly value={ideasPrompt}/><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => copy(ideasPrompt)}>So‘rovni nusxalash</button><label className="block text-xs text-gray-300">AI javobi (JSON)<textarea className={`${input} min-h-32`} disabled={busy} value={ideasText} onChange={e => setIdeasText(e.target.value)} /></label><button type="button" className="btn btn-secondary" disabled={busy || !ideasText.trim()} onClick={() => { try { setIdeas(parseReferenceIdeas(ideasText)); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'G‘oyalar noto‘g‘ri.'); } }}>G‘oyalarni ko‘rish</button><div className="grid gap-2 sm:grid-cols-2">{ideas.map((idea, i) => <button type="button" key={i} disabled={busy} onClick={() => pick(idea)} className="rounded-lg border border-white/10 p-3 text-left text-sm text-white"><strong>{idea.title}</strong><span className="mt-1 block text-xs text-gray-300">{idea.hook}</span><span className="mt-1 block text-xs text-yellow-300">{idea.thumbnailText}</span></button>)}</div><div className="flex items-end gap-2"><label className="flex-1 text-xs text-gray-300">Yoki o‘z mavzuingiz<input className={input} maxLength={160} value={ownTitle} onChange={e => setOwnTitle(e.target.value)}/></label><button type="button" className="btn btn-secondary" disabled={busy || !ownTitle.trim()} onClick={() => pick({title:ownTitle,hook:ownTitle,thumbnailText:ownTitle.slice(0,100)})}>Tanlash</button></div><p className="text-xs text-gray-400">Kiritilgan ro‘yxat mavzu tanlanmaguncha faqat shu sahifada turadi.</p></section>}
    {work?.stage === 'script' && <section className={panel}><h2 className="font-bold text-white">03 · Ssenariyni tasdiqlash</h2><p className="text-sm text-gray-300">Tanlangan AI bilan ssenariy yarating yoki matnni qo‘lda kiriting. Davomiylik va yakunni tekshirib, o‘zingiz tasdiqlang.</p><button type="button" className="btn btn-primary" disabled={busy} onClick={() => generateDraft('script')}>AI bilan ssenariy yozish</button><textarea className={`${input} min-h-32`} readOnly value={scriptPrompt}/><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => copy(scriptPrompt)}>So‘rovni nusxalash</button><label className="block text-xs text-gray-300">Ovoz uchun ssenariy<textarea className={`${input} min-h-48`} disabled={busy} value={script} onChange={e => setScript(e.target.value)} maxLength={50000}/></label><p className="text-xs text-gray-400">Matn tasdiqlanganda saqlanadi; oldin faqat shu sahifada turadi.</p><button type="button" className="btn btn-primary" disabled={busy || script.trim().length < 30} onClick={approve}>Ssenariyni tasdiqlash</button></section>}
    {work?.script && work.stage !== 'script' && <section className={panel}><details><summary className="cursor-pointer text-sm text-white">Tasdiqlangan ssenariyni ko‘rish</summary><p className="mt-3 whitespace-pre-wrap text-sm text-gray-300">{work.script}</p></details><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => copy(work.script!)}>Ovoz yaratish uchun nusxalash</button></section>}
    {work?.stage === 'audio' && <section className={panel}><h2 className="font-bold text-white">04 · Tayyor ovoz</h2><p className="text-sm text-gray-300">Tasdiqlangan matndan ovozni o‘zingiz xohlagan dasturda yarating, keyin shu yerga yuklang. Fayl faqat shu brauzerda saqlanadi, boshqa xizmatga yuborilmaydi.</p><label className="btn btn-secondary cursor-pointer">Ovoz faylini tanlash<input type="file" className="hidden" accept="audio/*" disabled={busy} onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }}/></label><p className="text-xs text-gray-400">50 MB gacha. Boshqa ovoz uchun alohida yangi ish oching.</p></section>}
    {work?.stage === 'visual-pending' && <section className={panel}><h2 className="font-bold text-white">05 · Hikoya bo‘yicha kadr rejasi</h2><p className="text-sm text-gray-300">{work.audio?.filename} · ovoz {Math.round(work.audio?.durationSec ?? 0)} soniya · tanlangan davomiylik {work.durationSec} soniya. Reja ovozning haqiqiy davomiyligini to‘liq qoplaydi.</p>{audioUrl && <audio controls src={audioUrl} className="w-full"/>}
      {work.audio && Math.abs(work.audio.durationSec-work.durationSec) > 5 && <p className="text-sm text-amber-200">Ovoz davomiyligi tanlangan vaqtdan farq qiladi. Tayyor video uchun ular mosligini tekshiring; audio o‘zgartirilmaydi.</p>}
      {work.storyboard ? <><p className="text-sm text-emerald-300">{work.storyboard.length} kadrli reja saqlandi.</p><details><summary className="cursor-pointer text-sm text-white">Rejani ko‘rish</summary><ol className="mt-3 space-y-2 text-sm text-gray-300">{work.storyboard.map((shot, i) => <li key={i}>{shot.start.toFixed(1)}–{shot.end.toFixed(1)}s · <strong>{shot.location}</strong> · {shot.action}</li>)}</ol></details></> : <>
      <p className="text-sm text-gray-300">AI bilan kadr rejasi qoralamasini yarating yoki qo‘lda kiriting. Matnning audio vaqtiga mosligi taxminiy; reja to‘liq davomiylikni qoplab, uzun videoda bir nechta joyni ko‘rsatishi kerak.</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={generateStoryboard}>AI bilan kadr rejasini yaratish</button><textarea className={`${input} min-h-36`} readOnly value={storyboardPrompt}/><button type="button" className="btn btn-secondary btn-sm" disabled={busy || !storyboardPrompt} onClick={() => copy(storyboardPrompt)}>Kadr rejasi so‘rovini nusxalash</button>
      <label className="block text-xs text-gray-300">Kadr rejasi (JSON)<textarea className={`${input} min-h-36`} disabled={busy} value={storyboardText} onChange={e => { setStoryboardText(e.target.value); setStoryboardPreview([]); }} maxLength={2000000}/></label>
      <button type="button" className="btn btn-secondary" disabled={busy || !storyboardText.trim() || !work.audio} onClick={() => { try { setStoryboardPreview(parseReferenceStoryboard(storyboardText, work.audio!.durationSec)); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Kadr rejasi noto‘g‘ri.'); } }}>Rejani tekshirish</button>
      {storyboardPreview.length > 0 && <><p className="text-sm text-gray-300">{storyboardPreview.length} ta kadr. SFXlar rejada ko‘rsatilgan; ularni avtomatik qo‘shish hali ulanmagan.</p><ol className="max-h-64 space-y-2 overflow-auto text-sm text-gray-300">{storyboardPreview.slice(0, 50).map((shot, i) => <li key={i}>{shot.start.toFixed(1)}–{shot.end.toFixed(1)}s · <strong>{shot.location}</strong> · {shot.action} {shot.soundEffects.length > 0 && `· SFX: ${shot.soundEffects.join(', ')}`}</li>)}</ol>{storyboardPreview.length > 50 && <p className="text-xs text-gray-400">Ro‘yxatda birinchi 50 ta kadr ko‘rsatilgan.</p>}<button type="button" className="btn btn-primary" disabled={busy} onClick={() => { if (!window.confirm('Kadr rejasini tasdiqlaysizmi? Saqlangan ovoz va eski ishlar o‘zgarmaydi.')) return; void run(async () => { await persist(approveReferenceStoryboard(work, storyboardText), work.revision); setStoryboardText(''); setStoryboardPreview([]); setInfo('Kadr rejasi alohida saqlandi.'); }); }}>Kadr rejasini tasdiqlash</button></>}
      <p className="text-xs text-gray-400">Reja tasdiqlanmaguncha faqat shu sahifada turadi.</p></>}
      <p className="text-sm text-amber-200">Bu reja video emas: fon yaratish, personaj animatsiyasi, SFX aralashtirish, qisqa namuna va to‘liq video renderi hali saytga ulanmagan.</p></section>}
  </div>;
}
