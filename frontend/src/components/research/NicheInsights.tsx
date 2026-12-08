import type { NicheInsights as Insights } from '@/types';

const fmt = (n: number) => Math.round(n).toLocaleString();
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** Free vidIQ-style analysis computed from live public YouTube data. */
export default function NicheInsights({ insights }: { insights: Insights }) {
  return (
    <div className="card space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="section-eyebrow">Jonli tahlil (vidIQ uslubida)</p>
        <span className="text-[11px] text-[var(--text-tertiary)]">
          Median: {fmt(insights.medianViewsPerHour)} ko‘rish/soat · faollik {pct(insights.medianEngagementRate)}
        </span>
      </div>

      {insights.outliers.length > 0 && (
        <div className="space-y-2">
          <p className="text-[12px] text-[var(--text-tertiary)]">Outlier videolar: kanal o‘rtachasidan necha barobar ko‘p ko‘rilgan</p>
          {insights.outliers.map((v) => (
            <a key={v.videoId} href={`https://www.youtube.com/watch?v=${v.videoId}`} target="_blank" rel="noopener noreferrer" className="flex items-start justify-between gap-3 py-1.5 border-b border-white/[0.04] last:border-0 hover:text-cyan-300">
              <span className="text-[13px] text-white">
                <span className={`mr-2 font-semibold ${v.outlierScore >= 3 ? 'text-emerald-300' : v.outlierScore >= 1 ? 'text-cyan-300' : 'text-[var(--text-tertiary)]'}`}>{v.outlierScore}x</span>
                {v.title}<span className="text-[var(--text-tertiary)]"> · {v.channelTitle}</span>
              </span>
              <span className="shrink-0 text-right text-[11px] text-[var(--text-tertiary)]">
                {fmt(v.viewCount)} ko‘rish<br />{fmt(v.viewsPerHour)}/soat · {pct(v.engagementRate)}
              </span>
            </a>
          ))}
        </div>
      )}

      {insights.keywordIdeas.length > 0 && (
        <div className="space-y-2">
          <p className="text-[12px] text-[var(--text-tertiary)]">Kalit so‘z imkoniyatlari: YouTube qidiruv takliflari, raqobat namunadagi sarlavhalar bo‘yicha</p>
          <div className="flex flex-wrap gap-2">
            {insights.keywordIdeas.map((k) => (
              <span key={k.keyword} title={`Takliflar ichida #${k.rank}, ${k.competingVideos} ta video sarlavhasida bor`} className="px-3 py-1.5 rounded-lg bg-emerald-500/[0.08] border border-emerald-500/[0.12] text-[12px] font-medium text-emerald-300">
                {k.keyword} <span className="text-emerald-300/60 ml-1">{k.opportunity}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] text-[var(--text-tertiary)]">Bepul: YouTube Data API va YouTube qidiruv takliflari asosida hisoblanadi. Qidiruv hajmi taxminiy, vidIQ’ning yopiq ma’lumotlari emas.</p>
    </div>
  );
}
