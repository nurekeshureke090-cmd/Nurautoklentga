'use client';

import McpMarketAnalysis from '@/components/analytics/McpMarketAnalysis';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Search,
  Loader2,
  Youtube,
  TrendingUp,
  Clock,
  Tag,
  Copy,
  Download,
  FileText,
  AlertTriangle,
  Flame,
  CalendarDays,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';
import { useSettings } from '@/context/SettingsContext';
import { youtubeApi, getStoredYouTubeKey } from '@/lib/api';
import type { ChannelInsight, TranscriptResult, TranscriptAnalysis, VideoInsight } from '@/types';

const YELLOW = ACCENTS.violet;

function fmtNum(n: number | null | undefined): string {
  if (!n || n <= 0) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function InsightsPage() {
  const { language } = useSettings();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ChannelInsight | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Video detali
  const [openVideo, setOpenVideo] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<Record<string, TranscriptResult | 'loading' | 'error'>>({});
  const [aiAnalysis, setAiAnalysis] = useState<Record<string, TranscriptAnalysis | 'loading' | 'error'>>({});
  const [sortBy, setSortBy] = useState<'outlier' | 'views' | 'viewsPerDay' | 'date'>('outlier');

  const run = async () => {
    if (!query.trim()) {
      toast.error('Kanal ID, @handle yoki havola kiriting');
      return;
    }
    if (!window.confirm('YouTube kanali va videolarining ochiq ma’lumotlari so‘raladi. Sayt kaliti ishlatilsa umumiy YouTube kvotasi, shaxsiy kalit bo‘lsa uning kvotasi sarflanadi. Davom etilsinmi?')) return;
    setLoading(true);
    setError(null);
    try {
      const res = await youtubeApi.insights(query.trim(), limit);
      setData(res);
      toast.success(`${res.channelName} tahlil qilindi`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tahlil amalga oshmadi';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const loadTranscript = async (videoId: string) => {
    setTranscript((prev) => ({ ...prev, [videoId]: 'loading' }));
    try {
      const res = await youtubeApi.transcript(videoId, language === 'uz' ? 'uz' : language === 'ru' ? 'ru' : 'en');
      setTranscript((prev) => ({ ...prev, [videoId]: res }));
      if (!res.available) toast.error('Bu videoda subtitr yo\'q');
    } catch {
      setTranscript((prev) => ({ ...prev, [videoId]: 'error' }));
      toast.error('Transkript yuklanmadi');
    }
  };

  const analyzeVideo = async (video: VideoInsight) => {
    if (!window.confirm('Video nomi va transkript AI xizmatiga yuboriladi. Xizmat kvotasi yoki xarajat bo‘lishi mumkin. Davom etilsinmi?')) return;
    setAiAnalysis((prev) => ({ ...prev, [video.id]: 'loading' }));
    try {
      const res = await youtubeApi.analyzeTranscript({
        videoId: video.id,
        title: video.title,
        durationSec: video.durationSec,
        lang: language === 'uz' ? 'uz' : language === 'ru' ? 'ru' : 'en',
      });
      setAiAnalysis((prev) => ({ ...prev, [video.id]: res }));
      toast.success('AI tahlil tayyor');
    } catch (err) {
      setAiAnalysis((prev) => ({ ...prev, [video.id]: 'error' }));
      toast.error(err instanceof Error ? err.message : 'AI tahlil amalga oshmadi');
    }
  };

  const sorted = useMemo(() => {
    if (!data) return [];
    const list = [...data.videos];
    if (sortBy === 'outlier') list.sort((a, b) => b.outlier - a.outlier);
    if (sortBy === 'views') list.sort((a, b) => b.viewCount - a.viewCount);
    if (sortBy === 'viewsPerDay') list.sort((a, b) => b.viewsPerDay - a.viewsPerDay);
    if (sortBy === 'date') list.sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
    return list;
  }, [data, sortBy]);

  const outliers = data?.videos.filter((v) => v.outlier >= 3).length ?? 0;

  // YouTube kaliti (brauzerda saqlangan) — bo'lmasa shu yerda kiritiladi
  const { apiKeys, setApiKey } = useSettings();
  const hasKey = Boolean(apiKeys.youtubeApiKey?.trim()) || Boolean(getStoredYouTubeKey());

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <StepHeader
        kicker="KANAL TAHLILI"
        step="06"
        color={YELLOW}
        title="vidIQ uslubidagi tahlil"
        desc="Istalgan YouTube kanalni kiriting — videolar, outlierlar, taglar, kalit so'zlar va to'liq transkript."
      />

      <McpMarketAnalysis/>

      {/* Kalit holati */}
      {!hasKey ? (
        <div className="rounded-xl border border-[#facc15]/35 bg-[#facc15]/[0.06] p-3">
          <p className="text-[12px] font-bold text-[#facc15]">YouTube Data API v3 kaliti</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">
            Bu bo‘lim alohida backend YouTube kaliti yoki brauzerda saqlangan shaxsiy kalitdan foydalanadi. Umumiy MCP qidiruv kaliti bu yerda ishlamaydi.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="password"
              placeholder="AIza…"
              onChange={(e) => setApiKey('youtubeApiKey', e.target.value.trim())}
              className="field-input flex-1 font-mono text-[12px]"
              autoComplete="off"
            />
            <a
              href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost-dark inline-flex items-center gap-1.5"
            >
              Kalit olish ↗
            </a>
            <Link href="/dashboard/settings" className="btn-ghost-dark inline-flex items-center gap-1.5">
              Sozlamalar
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
          <span className="active-badge">✓ YouTube API ulangan</span>
          <span>· kalit brauzerda saqlanadi, serverga yuborilmaydi</span>
        </div>
      )}

      {/* Qidiruv */}
      <div className="card flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') run();
            }}
            placeholder="@handle, kanal ID (UC...) yoki youtube.com/@handle havolasi"
            className="field-input !pl-10"
          />
        </div>
        <select
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
          className="field-input sm:w-32"
        >
          {[10, 20, 30, 50].map((n) => (
            <option key={n} value={n}>
              {n} video
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={run}
          disabled={loading}
          className="btn-yellow inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BarChart3 className="h-4 w-4" />}
          Tahlil qilish
        </button>
      </div>

      {error && (
        <div className="card border-red-500/25 bg-red-500/[0.06]">
          <p className="inline-flex items-start gap-2 text-[12.5px] font-semibold text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
          <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">
            Serverda <span className="font-mono text-[#facc15]">YOUTUBE_API_KEY</span> sozlanmagan bo&apos;lsa, tahlil ishlamaydi.
            Kalitsiz ham ishlashi uchun &quot;scrape&quot; zaxira yo&apos;li qo&apos;shilgan (cheklangan).
          </p>
        </div>
      )}

      {loading && (
        <div className="card space-y-3 py-10 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#facc15]" />
          <p className="text-[13px] font-bold text-white">Kanal tahlil qilinmoqda…</p>
          <p className="text-[11.5px] text-[var(--text-tertiary)]">
            Kanal ma&apos;lumoti → videolar → statistika → outlierlar → taglar
          </p>
        </div>
      )}

      {data && !loading && (
        <>
          {/* Kanal header */}
          <div className="card flex flex-col gap-5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#facc15]/25 bg-[#facc15]/10">
                {data.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.thumbnail} alt={data.channelName} className="h-full w-full object-cover" />
                ) : (
                  <Youtube className="h-6 w-6 text-red-500" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-extrabold text-white">{data.channelName}</h3>
                <p className="truncate text-[11.5px] text-[var(--text-tertiary)]">
                  {data.handle ? `${data.handle} · ` : ''}
                  {data.source === 'api-key' ? 'YouTube API' : data.source === 'oauth' ? 'Ulangan kanal' : 'Scrape'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-auto">
              {[
                { label: 'Obunachi', value: fmtNum(data.subscriberCount) },
                { label: "O'rt. ko'rish", value: fmtNum(data.averageViews) },
                { label: 'Mediana', value: fmtNum(data.medianViews) },
                { label: 'Video/oy', value: String(data.uploadsPerMonth) },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-[#232329] bg-[#0c0c11] px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">{s.label}</p>
                  <p className="font-mono text-[15px] font-extrabold text-white">{s.value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Health + best time */}
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <div className="card">
              <p className="field-label">Kanal salomatligi</p>
              <div className="flex items-end gap-2">
                <span className="font-mono text-[34px] font-extrabold leading-none text-[#facc15]">{data.health.score}</span>
                <span className="pb-1 text-[12px] text-[var(--text-tertiary)]">/100</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1f1f23]">
                <div className="h-full rounded-full bg-[#facc15]" style={{ width: `${data.health.score}%` }} />
              </div>
              <ul className="mt-3 space-y-1 text-[11.5px] text-[var(--text-secondary)]">
                {data.health.notes.map((n, i) => (
                  <li key={i}>• {n}</li>
                ))}
              </ul>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="card">
                <p className="field-label inline-flex items-center gap-1.5">
                  <Flame className="h-3 w-3" /> Outlier videolar
                </p>
                <p className="font-mono text-[26px] font-extrabold text-white">{outliers}</p>
                <p className="text-[11.5px] text-[var(--text-tertiary)]">
                  Kanal medianasidan 3x+ ko&apos;p ko&apos;rilgan videolar — shu mavzularni takrorlang
                </p>
              </div>
              <div className="card">
                <p className="field-label inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3 w-3" /> Eng yaxshi vaqt
                </p>
                <p className="font-mono text-[18px] font-extrabold text-white">
                  {data.bestWeekday ?? '—'}
                  {data.bestHour !== null ? `, ${String(data.bestHour).padStart(2, '0')}:00` : ''}
                </p>
                <p className="text-[11.5px] text-[var(--text-tertiary)]">Ko&apos;rishlar bo&apos;yicha eng samarali kun va soat (UTC)</p>
              </div>
            </div>
          </div>

          {/* Kalit so'zlar + taglar */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card">
              <p className="field-label inline-flex items-center gap-1.5">
                <Lightbulb className="h-3 w-3" /> Kalit so&apos;z g&apos;oyalari
              </p>
              <div className="space-y-2">
                {data.keywordIdeas.map((k) => (
                  <div key={k.keyword} className="flex items-center gap-3 rounded-xl border border-[#232329] bg-[#0c0c11] px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-white">{k.keyword}</span>
                    <div className="flex items-center gap-3 text-[10.5px]">
                      <span className="text-emerald-400">talab {k.demand}</span>
                      <span className="text-red-400">raqobat {k.competition}</span>
                      <span className="rounded-full bg-[#facc15]/15 px-2 py-0.5 font-extrabold text-[#facc15]">{k.score}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(k.keyword);
                        toast.success('Nusxalandi');
                      }}
                      className="text-[var(--text-tertiary)] hover:text-white"
                      aria-label="Nusxalash"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="mb-2 flex items-center justify-between">
                <p className="field-label !mb-0 inline-flex items-center gap-1.5">
                  <Tag className="h-3 w-3" /> Eng ko&apos;p ishlatilgan taglar
                </p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(data.topTags.map((t) => t.tag).join(', '));
                    toast.success('Barcha taglar nusxalandi');
                  }}
                  className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1 !px-2 text-[11px]"
                >
                  <Copy size={12} /> Hammasi
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.topTags.map((t) => (
                  <span
                    key={t.tag}
                    className="rounded-full border border-[#27272d] bg-[#141417] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                  >
                    {t.tag} <span className="text-[#facc15]">×{t.count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Videolar jadvali */}
          <div className="card overflow-hidden">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="field-label !mb-0 inline-flex items-center gap-1.5">
                <TrendingUp className="h-3 w-3" /> Videolar ({data.videos.length})
              </p>
              <div className="chip-row">
                {(
                  [
                    { id: 'outlier', label: 'Outlier' },
                    { id: 'views', label: "Ko'rish" },
                    { id: 'viewsPerDay', label: 'Kunlik' },
                    { id: 'date', label: 'Sana' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSortBy(s.id)}
                    className={`genre-chip !px-2.5 !py-1 !text-[11px] ${sortBy === s.id ? 'active' : ''}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {sorted.map((v) => (
                <VideoRow
                  key={v.id}
                  video={v}
                  open={openVideo === v.id}
                  onToggle={() => setOpenVideo(openVideo === v.id ? null : v.id)}
                  transcript={transcript[v.id]}
                  onLoadTranscript={() => loadTranscript(v.id)}
                  aiAnalysis={aiAnalysis[v.id]}
                  onAnalyze={() => analyzeVideo(v)}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </motion.div>
  );
}

function VideoRow({
  video,
  open,
  onToggle,
  transcript,
  onLoadTranscript,
  aiAnalysis,
  onAnalyze,
}: {
  video: VideoInsight;
  open: boolean;
  onToggle: () => void;
  transcript: TranscriptResult | 'loading' | 'error' | undefined;
  onLoadTranscript: () => void;
  aiAnalysis: TranscriptAnalysis | 'loading' | 'error' | undefined;
  onAnalyze: () => void;
}) {
  const isOutlier = video.outlier >= 3;
  return (
    <div
      className={`rounded-xl border transition ${
        isOutlier ? 'border-[#facc15]/35 bg-[#facc15]/[0.04]' : 'border-[#232329] bg-[#0c0c11]'
      }`}
    >
      <div className="flex items-start gap-3 p-2.5">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-[#1f1f23]">
            {video.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={video.thumbnail} alt="" className="h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[12px] font-semibold leading-snug text-white">{video.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10.5px] text-[var(--text-tertiary)]">
              <span>{fmtNum(video.viewCount)} ko&apos;rish</span>
              <span>· {fmtNum(video.viewsPerDay)}/kun</span>
              <span>· {video.durationText}</span>
              <span>· {fmtDate(video.publishedAt)}</span>
              {video.viewsToSubs !== null && <span className="text-[#facc15]">· {video.viewsToSubs}% obunachi</span>}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {isOutlier && (
                <span className="rounded bg-[#facc15]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#facc15]">
                  🔥 {video.outlier}× outlier
                </span>
              )}
              {video.titleHooks.map((h) => (
                <span key={h} className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-[var(--text-secondary)]">
                  {h}
                </span>
              ))}
              {video.flags
                .filter((f) => f !== 'outlier')
                .map((f) => (
                  <span key={f} className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] text-emerald-400">
                    {f}
                  </span>
                ))}
            </div>
          </div>
          {open ? <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" /> : <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />}
        </button>
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--text-tertiary)] hover:bg-white/[0.06] hover:text-white"
          aria-label="YouTube'da ochish"
        >
          <ExternalLink size={14} />
        </a>
      </div>

      {open && (
        <div className="space-y-3 border-t border-[#232329] p-3">
          {video.description && (
            <div>
              <p className="field-label !mb-1">Tavsif</p>
              <p className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#0c0c11] p-2 text-[11px] text-[var(--text-secondary)]">
                {video.description.slice(0, 1200)}
              </p>
            </div>
          )}

          {video.tags.length > 0 && (
            <div>
              <p className="field-label !mb-1 inline-flex items-center gap-1.5">
                <Tag className="h-3 w-3" /> Taglar ({video.tags.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {video.tags.map((t) => (
                  <span key={t} className="rounded-full bg-[#141417] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]">
                    {t}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(video.tags.join(', '));
                  toast.success('Taglar nusxalandi');
                }}
                className="btn-ghost-dark mt-2 inline-flex items-center gap-1.5 !py-1 !px-2 text-[11px]"
              >
                <Copy size={12} /> Taglarni nusxalash
              </button>
            </div>
          )}

          {/* Transkript */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="field-label !mb-0 inline-flex items-center gap-1.5">
                <FileText className="h-3 w-3" /> To&apos;liq matn (transkript)
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={onLoadTranscript}
                  disabled={transcript === 'loading'}
                  className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1 !px-2 text-[11px] disabled:opacity-50"
                >
                  {transcript === 'loading' ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                  Yuklash
                </button>
                {transcript && transcript !== 'loading' && transcript !== 'error' && transcript.available && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(transcript.text);
                        toast.success('Matn nusxalandi');
                      }}
                      className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1 !px-2 text-[11px]"
                    >
                      <Copy size={12} /> Matn
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([transcript.srt], { type: 'text/plain;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${video.id}.srt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1 !px-2 text-[11px]"
                    >
                      <Download size={12} /> .srt
                    </button>
                  </>
                )}
              </div>
            </div>

            {transcript === 'error' && <p className="text-[11px] text-red-400">Transkript yuklanmadi</p>}
            {transcript && transcript !== 'loading' && transcript !== 'error' && !transcript.available && (
              <p className="rounded-lg bg-[#0c0c11] p-2 text-[11px] text-[var(--text-tertiary)]">
                Bu videoda subtitr mavjud emas.
              </p>
            )}
            {transcript && transcript !== 'loading' && transcript !== 'error' && transcript.available && (
              <div className="max-h-56 overflow-y-auto rounded-lg bg-[#0c0c11] p-2">
                <p className="mb-1 font-mono text-[10px] uppercase text-[#facc15]">
                  til: {transcript.language} · {transcript.lines.length} satr
                </p>
                {transcript.lines.map((l, i) => (
                  <p key={i} className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    <span className="mr-2 font-mono text-[10px] text-[#facc15]">
                      {Math.floor(l.startSec / 60)}:{String(l.startSec % 60).padStart(2, '0')}
                    </span>
                    {l.text}
                  </p>
                ))}
              </div>
            )}
            {!transcript && (
              <p className="text-[11px] text-[var(--text-tertiary)]">
                &quot;Yuklash&quot; tugmasini bosing — video to&apos;liq matni olinadi (subtitr bo&apos;lsa).
              </p>
            )}
          </div>

          {/* AI tahlil */}
          <div className="border-t border-[#232329] pt-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="field-label !mb-0 inline-flex items-center gap-1.5">
                <Sparkles className="h-3 w-3" /> AI tahlil (hook, struktura, keyingi g&apos;oya)
              </p>
              <button
                type="button"
                onClick={onAnalyze}
                disabled={aiAnalysis === 'loading'}
                className="btn-yellow inline-flex items-center gap-1.5 !py-1 !px-2.5 text-[11px] disabled:opacity-60"
              >
                {aiAnalysis === 'loading' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                AI tahlil qilish
              </button>
            </div>

            {aiAnalysis === 'error' && (
              <p className="rounded-lg bg-red-500/10 p-2 text-[11px] text-red-300">
                Tahlil amalga oshmadi — Gemini kaliti kiritilganini tekshiring (Sozlamalar → Ulanishlar).
              </p>
            )}

            {aiAnalysis && aiAnalysis !== 'loading' && aiAnalysis !== 'error' && (
              <div className="space-y-2.5 rounded-xl border border-[#facc15]/20 bg-[#facc15]/[0.04] p-3">
                <p className="text-[11.5px] leading-relaxed text-[var(--text-secondary)]">{aiAnalysis.summary}</p>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-[#0c0c11] p-2">
                    <p className="mb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">Hook</p>
                    <p className="text-[11px] italic text-[var(--text-secondary)]">&quot;{aiAnalysis.hook.quote}&quot;</p>
                    <p className="mt-1 text-[10.5px] text-[var(--text-tertiary)]">
                      {aiAnalysis.hook.type} · {aiAnalysis.hook.verdict}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0c0c11] p-2">
                    <p className="mb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">Statistika</p>
                    <p className="text-[10.5px] text-[var(--text-tertiary)]">
                      {aiAnalysis.stats.words} so&apos;z · {aiAnalysis.stats.minutes} daq ·{' '}
                      {aiAnalysis.stats.wordsPerMinute} so&apos;z/daq
                      <br />
                      {aiAnalysis.stats.questions} savol · {aiAnalysis.stats.numbers} raqam
                    </p>
                  </div>
                </div>

                {aiAnalysis.structure.length > 0 && (
                  <div>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">Struktura</p>
                    <div className="space-y-1">
                      {aiAnalysis.structure.map((st, i) => (
                        <div key={i} className="flex gap-2 text-[11px]">
                          <span className="shrink-0 font-mono text-[10px] text-[#facc15]">
                            {Math.floor(st.atSec / 60)}:{String(st.atSec % 60).padStart(2, '0')}
                          </span>
                          <span className="shrink-0 font-bold text-white">{st.label}</span>
                          <span className="text-[var(--text-tertiary)]">{st.note}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">Uslublar</p>
                    <ul className="space-y-0.5 text-[10.5px] text-[var(--text-secondary)]">
                      {aiAnalysis.patterns.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-red-400">Zaif joylar</p>
                    <ul className="space-y-0.5 text-[10.5px] text-[var(--text-secondary)]">
                      {aiAnalysis.weakSpots.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {aiAnalysis.reusablePhrases.length > 0 && (
                  <div>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">
                      Qayta ishlatish mumkin
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {aiAnalysis.reusablePhrases.map((p, i) => (
                        <span key={i} className="rounded-full bg-[#141417] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {aiAnalysis.nextVideoIdea.title && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2">
                    <p className="mb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                      Keyingi video g&apos;oyasi
                    </p>
                    <p className="text-[11.5px] font-bold text-white">{aiAnalysis.nextVideoIdea.title}</p>
                    <ul className="mt-1 space-y-0.5 text-[10.5px] text-[var(--text-secondary)]">
                      {aiAnalysis.nextVideoIdea.outline.map((o, i) => (
                        <li key={i}>{i + 1}. {o}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${aiAnalysis.nextVideoIdea.title}\n\n${aiAnalysis.nextVideoIdea.outline.map((o, i) => `${i + 1}. ${o}`).join('\n')}`,
                        );
                        toast.success('G\'oya nusxalandi');
                      }}
                      className="btn-ghost-dark mt-2 inline-flex items-center gap-1.5 !py-1 !px-2 text-[10.5px]"
                    >
                      <Copy size={11} /> Nusxalash
                    </button>
                  </div>
                )}
              </div>
            )}

            {!aiAnalysis && (
              <p className="text-[11px] text-[var(--text-tertiary)]">
                Transkriptdan hook, struktura va keyingi video g&apos;oyasini ajratib beradi.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
