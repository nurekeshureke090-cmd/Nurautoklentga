'use client';

/**
 * Nisha radari — qizib turgan, raqobati kam mavzularni topadi.
 *
 * Asosiy g'oya: kichik kanalning tez o'sayotgan videosi mavzu tortayotganini
 * bildiradi. Katta kanalning million ko'rishi esa obunachilari tufayli —
 * yangi kirgan uchun foydasiz signal.
 */

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  ExternalLink,
  Flame,
  Lightbulb,
  Loader2,
  Radar as RadarIcon,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { youtubeApi } from '@/lib/api';
import type { RadarResult, RadarVideo } from '@/types';
import { usePipeline } from '@/context/PipelineContext';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';

const ACCENT = ACCENTS.emerald ?? '#10b981';
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

function ageText(hours: number): string {
  if (hours < 24) return `${hours} soat`;
  return `${Math.round(hours / 24)} kun`;
}

/** Baho rangi — yuqori bo'lsa yashil, past bo'lsa kulrang */
function scoreColor(score: number): string {
  if (score >= 70) return '#22c55e';
  if (score >= 45) return '#eab308';
  return '#6b7280';
}

function VideoRow({ v }: { v: RadarVideo }) {
  const small = v.subscriberCount > 0 && v.subscriberCount < 50_000;

  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg font-mono text-[13px] font-bold"
        style={{ background: `${scoreColor(v.opportunity)}1f`, color: scoreColor(v.opportunity) }}
      >
        {v.opportunity}
      </span>

      <div className="min-w-0 flex-1">
        <a
          href={v.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-1.5 text-[13px] font-medium leading-[1.4] text-white hover:text-emerald-300"
        >
          <span className="line-clamp-2">{v.title}</span>
          <ExternalLink size={11} className="mt-1 shrink-0 opacity-50" />
        </a>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <TrendingUp size={11} /> {compact(v.viewsPerHour)}/soat
          </span>
          <span>{compact(v.viewCount)} ko&apos;rish</span>
          <span className={`inline-flex items-center gap-1 ${small ? 'text-emerald-400' : ''}`}>
            <Users size={11} /> {compact(v.subscriberCount)}
            {small && ' — kichik'}
          </span>
          <span>{ageText(v.ageHours)} oldin</span>
        </div>
      </div>
    </div>
  );
}

export default function RadarPage() {
  const { youtubeChannel, selectIdea } = usePipeline();

  const [seedText, setSeedText] = useState('');
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RadarResult | null>(null);

  const seeds = useMemo(
    () => seedText.split(',').map((s) => s.trim()).filter(Boolean),
    [seedText],
  );

  const scan = useCallback(async () => {
    setLoading(true);
    setError('');
    const toastId = toast.loading('YouTube skanerlanmoqda...');

    try {
      const params: { seeds?: string[]; channel?: string; days: number } = { days };
      if (seeds.length > 0) params.seeds = seeds;
      else if (youtubeChannel?.channelId) params.channel = youtubeChannel.channelId;

      if (!params.seeds && !params.channel) {
        throw new Error("Yo'nalish kiriting yoki kanalingizni ulang");
      }

      const res = await youtubeApi.radar(params);
      setResult(res);

      if (res.topics.length === 0) {
        toast('Hozircha kuchli imkoniyat topilmadi — boshqa yo\'nalish sinab ko\'ring', { id: toastId });
      } else {
        toast.success(`${res.topics.length} ta mavzu topildi`, { id: toastId });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Radar ishlamadi';
      setError(message);
      toast.error(message, { id: toastId });
    } finally {
      setLoading(false);
    }
  }, [seeds, days, youtubeChannel]);

  /** Topilgan g'oyani quvurga uzatish — mijozga darhol ko'rsatish uchun */
  const useIdea = useCallback(
    (title: string, keyword: string, angle: string) => {
      selectIdea({
        title,
        hook: angle,
        description: angle,
        contentGapUsed: keyword,
        estimatedViews: 0,
        difficulty: 'medium',
        tags: [keyword],
      } as never);
      toast.success('G\'oya tanlandi — Ssenariy bosqichiga o\'ting');
    },
    [selectIdea],
  );

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
      <StepHeader
        kicker="RADAR · YANGI NISHALAR"
        step="★"
        color={ACCENT}
        title="Qizib turgan mavzularni toping"
        desc="Kichik kanalda tez o'sayotgan video mavzu tortayotganini bildiradi — raqobat kam paytida kirish imkoni."
      />

      {error && (
        <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">
          {error}
        </div>
      )}

      {/* Qidiruv */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card">
        <div className="mb-3 flex items-center gap-2.5">
          <Search size={16} style={{ color: ACCENT }} />
          <div>
            <p className="section-eyebrow mb-0">YO&apos;NALISHLAR</p>
            <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">
              Vergul bilan ajrating. Bo&apos;sh qoldirsangiz kanalingiz mavzularidan olinadi.
            </p>
          </div>
        </div>

        <input
          value={seedText}
          onChange={(e) => setSeedText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !loading) scan(); }}
          placeholder="masalan: qadimiy sirlar, kosmik hodisalar, tarixiy jinoyatlar"
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-[13px] text-white placeholder:text-white/20 focus:border-emerald-500/40 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-[var(--text-muted)]">Oxirgi:</span>
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className="rounded-lg border px-2.5 py-1 text-[12px] transition-all"
              style={
                days === d
                  ? { borderColor: `${ACCENT}55`, background: `${ACCENT}0f`, color: ACCENT }
                  : { borderColor: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)' }
              }
            >
              {d} kun
            </button>
          ))}

          <button
            type="button"
            onClick={scan}
            disabled={loading}
            className="btn btn-primary btn-sm ml-auto disabled:opacity-40"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RadarIcon size={14} />}
            Skanerlash
          </button>
        </div>

        {!youtubeChannel && seeds.length === 0 && (
          <p className="mt-3 text-[11px] text-[var(--text-muted)]">
            Kanalingizni ulasangiz yo&apos;nalishlar avtomatik olinadi —{' '}
            <Link href="/dashboard/youtube" className="text-emerald-400 hover:underline">YouTube bosqichi</Link>
          </p>
        )}
      </motion.div>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* AI xulosasi */}
            {result.verdict && (
              <div className="card card-gradient-border">
                <p className="section-eyebrow mb-2 flex items-center gap-1.5">
                  <Flame size={12} style={{ color: ACCENT }} /> XULOSA
                </p>
                <p className="text-[13px] leading-[1.6] text-[var(--text-secondary)]">{result.verdict}</p>
              </div>
            )}

            {/* G'oyalar */}
            {result.ideas.length > 0 && (
              <div className="card">
                <p className="section-eyebrow mb-3 flex items-center gap-1.5">
                  <Lightbulb size={12} style={{ color: ACCENT }} /> TAYYOR G&apos;OYALAR
                </p>
                <div className="space-y-2.5">
                  {result.ideas.map((idea, i) => (
                    <div
                      key={i}
                      className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-white">{idea.title}</p>
                        {idea.angle && (
                          <p className="mt-0.5 text-[12px] leading-[1.5] text-[var(--text-tertiary)]">{idea.angle}</p>
                        )}
                        {idea.keyword && (
                          <span className="badge badge-neutral mt-1.5 text-[10px]">{idea.keyword}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => useIdea(idea.title, idea.keyword, idea.angle)}
                        className="btn btn-secondary btn-sm shrink-0"
                      >
                        Shu mavzuda yasash <ArrowRight size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mavzular */}
            {result.topics.length === 0 ? (
              <div className="card py-10 text-center">
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {result.checkedVideos} ta video tekshirildi — kuchli imkoniyat topilmadi.
                </p>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  Boshqa yo&apos;nalish yoki uzunroq davr sinab ko&apos;ring.
                </p>
              </div>
            ) : (
              result.topics.map((topic, i) => (
                <motion.div
                  key={topic.keyword}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06, ease: EASE }}
                  className="card"
                >
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg font-mono text-[13px] font-bold"
                      style={{ background: `${scoreColor(topic.score)}1f`, color: scoreColor(topic.score) }}
                    >
                      {topic.score}
                    </span>
                    <h4 className="text-[15px] font-semibold text-white">{topic.keyword}</h4>
                    {topic.smallChannelHits > 0 && (
                      <span
                        className="badge ml-auto text-[10px]"
                        style={{ background: `${ACCENT}14`, border: `1px solid ${ACCENT}33`, color: ACCENT }}
                      >
                        {topic.smallChannelHits} ta kichik kanal
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {topic.videos.map((v) => <VideoRow key={v.videoId} v={v} />)}
                  </div>
                </motion.div>
              ))
            )}

            <p className="text-center text-[11px] text-[var(--text-muted)]">
              {result.checkedVideos} ta video tekshirildi · baho: tezlik, kanal kichikligi, qamrov va yangilik
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
