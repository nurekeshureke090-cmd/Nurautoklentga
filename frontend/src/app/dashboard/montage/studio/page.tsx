'use client';

/**
 * huashu-motion Studio (mini) — filmni kadrma-kadr ko'rish va tahrirlash.
 *
 * Asl `om studio` Chrome renderer'i va CLI bilan ishlaydi; bu sahifa uning brauzerdagi
 * muhim qismini beradi: seek/scrub, sahnalar chizig'i, o'zgaruvchilar (matn/rang) va
 * vaqtni bosish bilan izoh (frame comment) — izohlar `nurauto_huashu_notes`ga yoziladi.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { ArrowLeft, MessageSquarePlus, Play, Pause, Scissors, Timer } from 'lucide-react';
import { parseFilmHtml } from '@/components/huashu/parseFilm';

interface Variable {
  id: string;
  type: string;
  label: string;
  default: unknown;
  min?: number;
  max?: number;
  step?: number;
}

interface Note {
  id: string;
  time: number;
  text: string;
  scene?: string;
  createdAt: number;
}

const NOTES_KEY = 'nurauto_huashu_notes';

export default function HuashuStudioPage() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [title, setTitle] = useState('film');
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [vars, setVars] = useState<Variable[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [labels, setLabels] = useState<Array<{ name: string; time: number }>>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [comment, setComment] = useState('');

  /* ── Film manbasi: sessionStorage (montajdan) yoki fayl yuklash ── */
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem('nurauto_huashu_film');
    } catch {}
    if (raw) {
      const parsed = parseFilmHtml(raw);
      setHtml(raw);
      setVars(parsed.variables);
      setValues(
        Object.fromEntries(parsed.variables.map((v) => [v.id, String(v.default ?? '')])),
      );
      setTitle(parsed.title);
    }
    try {
      const n = JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]');
      if (Array.isArray(n)) setNotes(n);
    } catch {}
  }, []);

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? '');
      const parsed = parseFilmHtml(raw);
      setHtml(raw);
      setVars(parsed.variables);
      setValues(Object.fromEntries(parsed.variables.map((v) => [v.id, String(v.default ?? '')])));
      setTitle(parsed.title || file.name);
      toast.success('Film yuklandi');
    };
    reader.readAsText(file);
  };

  /* ── Engine bilan bog'lanish ── */
  const engine = useCallback(() => {
    const win = iframeRef.current?.contentWindow as
      | (Window & {
          __omEngine?: {
            duration: () => number;
            preview: (t: number, playing?: boolean) => void;
            info: () => { labels: Record<string, number> };
          };
          __omReady?: boolean;
        })
      | undefined;
    if (!win?.__omReady || !win.__omEngine) return null;
    return win.__omEngine;
  }, []);

  const applyVariables = useCallback(
    (next: Record<string, string>) => {
      const win = iframeRef.current?.contentWindow as
        | (Window & { __omVariables?: Record<string, unknown>; __omEngine?: { preview: (t: number) => void } })
        | undefined;
      if (!win) return;
      win.__omVariables = { ...(win.__omVariables ?? {}), ...next };
      // qayta render: iframe'ni qayta yuklamasdan timeline'ni qayta qurish uchun reload
      if (iframeRef.current) iframeRef.current.src = iframeRef.current.src;
      toast.success('O‘zgaruvchilar qo‘llandi');
    },
    [],
  );

  const boot = useCallback(() => {
    const eng = engine();
    if (!eng) return;
    setDuration(eng.duration());
    const info = eng.info();
    const entries = Object.entries(info.labels ?? {})
      .filter(([n]) => n.startsWith('scene:'))
      .map(([name, t]) => ({ name: name.replace('scene:', ''), time: t as number }))
      .sort((a, b) => a.time - b.time);
    setLabels(entries);
    eng.preview(0, false);
  }, [engine]);

  // Playback loop
  const rafRef = useRef<number>(0);
  const t0Ref = useRef(0);
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      return;
    }
    const eng = engine();
    if (!eng) return;
    t0Ref.current = performance.now() - time * 1000;
    const step = () => {
      const t = (performance.now() - t0Ref.current) / 1000;
      if (t >= duration) {
        setTime(duration);
        setPlaying(false);
        eng.preview(duration, false);
        return;
      }
      setTime(t);
      eng.preview(t, true);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, duration, engine]);

  const seek = (t: number) => {
    const eng = engine();
    if (!eng) return;
    const clamped = Math.max(0, Math.min(duration, t));
    setTime(clamped);
    eng.preview(clamped, false);
  };

  const addNote = () => {
    if (!comment.trim()) return;
    const scene = labels.filter((l) => l.time <= time).pop()?.name;
    const note: Note = {
      id: `n-${Date.now()}`,
      time,
      text: comment.trim(),
      scene,
      createdAt: Date.now(),
    };
    const next = [note, ...notes].slice(0, 100);
    setNotes(next);
    localStorage.setItem(NOTES_KEY, JSON.stringify(next));
    setComment('');
    toast.success(`Izoh qo‘shildi · ${fmt(note.time)}`);
  };

  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  const sceneAt = useMemo(() => {
    const past = labels.filter((l) => l.time <= time);
    const last = past[past.length - 1];
    return last ? last.name : '—';
  }, [labels, time]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/montage" className="btn-ghost-dark inline-flex items-center gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" /> Montajga
          </Link>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#facc15]">HUASHU STUDIO</p>
            <h1 className="text-[18px] font-extrabold text-white">{title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="btn-ghost-dark inline-flex cursor-pointer items-center gap-1.5">
            <Scissors className="h-3.5 w-3.5" /> Film yuklash (.html)
            <input
              type="file"
              accept=".html,text/html"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
          </label>
        </div>
      </div>

      {!html && (
        <div className="card p-6 text-center text-[12.5px] text-[var(--text-tertiary)]">
          Film topilmadi. <Link href="/dashboard/montage" className="text-[#facc15] underline">Montaj</Link> sahifasida
          «huashu-motion» filmini yarating, yoki tayyor <code>.html</code> faylni yuklang.
        </div>
      )}

      {html && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div className="card overflow-hidden p-0">
              <iframe
                ref={iframeRef}
                title="huashu film"
                srcDoc={html}
                onLoad={boot}
                sandbox="allow-scripts allow-same-origin"
                className="block h-[52vh] w-full border-0 bg-black"
              />
            </div>

            {/* Transport */}
            <div className="card space-y-2 p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="grid h-9 w-9 place-items-center rounded-full bg-[#facc15] text-[#0c0c11]"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={Math.max(duration, 1)}
                  step={0.02}
                  value={time}
                  onChange={(e) => seek(Number(e.target.value))}
                  className="flex-1 accent-[#facc15]"
                />
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {fmt(time)} / {fmt(duration)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {labels.map((l) => (
                  <button
                    key={`${l.name}-${l.time}`}
                    type="button"
                    onClick={() => seek(l.time)}
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold transition ${
                      sceneAt === l.name ? 'bg-[#facc15] text-[#0c0c11]' : 'bg-[#141417] text-[var(--text-tertiary)]'
                    }`}
                  >
                    {l.name} · {fmt(l.time)}
                  </button>
                ))}
              </div>
            </div>

            {/* Izohlar */}
            <div className="card space-y-2 p-3">
              <p className="field-label !mb-0 inline-flex items-center gap-1.5">
                <MessageSquarePlus className="h-3 w-3" /> Kadrga izoh ({fmt(time)} · {sceneAt})
              </p>
              <div className="flex gap-2">
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addNote()}
                  placeholder="Masalan: bu kadrda sarlavha juda kichik, kattalashtir"
                  className="field-input flex-1"
                />
                <button type="button" onClick={addNote} className="btn-yellow !py-1.5 text-[11.5px]">
                  Qo‘shish
                </button>
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {notes.length === 0 && (
                  <p className="text-[11px] text-[var(--text-tertiary)]">Hozircha izoh yo‘q.</p>
                )}
                {notes.map((n) => (
                  <div key={n.id} className="flex items-start gap-2 rounded-lg bg-[#0c0c11] p-2">
                    <button
                      type="button"
                      onClick={() => seek(n.time)}
                      className="shrink-0 rounded bg-[#232329] px-1.5 py-0.5 font-mono text-[10px] text-[#facc15]"
                    >
                      {fmt(n.time)}
                    </button>
                    <p className="flex-1 text-[11px] text-[var(--text-secondary)]">{n.text}</p>
                    <button
                      type="button"
                      onClick={() => {
                        const next = notes.filter((x) => x.id !== n.id);
                        setNotes(next);
                        localStorage.setItem(NOTES_KEY, JSON.stringify(next));
                      }}
                      className="text-[10px] text-[var(--text-muted)] hover:text-red-400"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* O'zgaruvchilar */}
          <div className="card space-y-3 p-3">
            <p className="field-label !mb-0 inline-flex items-center gap-1.5">
              <Timer className="h-3 w-3" /> Kompozitsiya o‘zgaruvchilari
            </p>
            {vars.length === 0 && (
              <p className="text-[11px] text-[var(--text-tertiary)]">
                Bu filmda o‘zgaruvchi yo‘q (data-composition-variables).
              </p>
            )}
            {vars.map((v) => (
              <label key={v.id} className="block">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  {v.label} <span className="font-mono lowercase text-[var(--text-muted)]">{v.id}</span>
                </span>
                {v.type === 'color' ? (
                  <input
                    type="color"
                    value={values[v.id] ?? '#facc15'}
                    onChange={(e) => setValues((s) => ({ ...s, [v.id]: e.target.value }))}
                    className="h-8 w-full rounded bg-transparent"
                  />
                ) : v.type === 'number' ? (
                  <input
                    type="number"
                    min={v.min}
                    max={v.max}
                    step={v.step}
                    value={values[v.id] ?? ''}
                    onChange={(e) => setValues((s) => ({ ...s, [v.id]: e.target.value }))}
                    className="field-input"
                  />
                ) : (
                  <textarea
                    rows={2}
                    value={values[v.id] ?? ''}
                    onChange={(e) => setValues((s) => ({ ...s, [v.id]: e.target.value }))}
                    className="field-input"
                  />
                )}
              </label>
            ))}
            {vars.length > 0 && (
              <button
                type="button"
                onClick={() => applyVariables(values)}
                className="btn-yellow w-full !py-1.5 text-[11.5px]"
              >
                Qo‘llash
              </button>
            )}
            <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
              huashu-motion kontrakti: sarlavha, rang va vaqtlar o‘zgaruvchi sifatida turadi — kodni
              tegmasdan o‘zgartirish mumkin.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
