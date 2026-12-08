'use client';

import { useEffect, useState } from 'react';
import { fetchVidiqInsights, VidiqError, type VidiqInsights as Insights } from '@/lib/vidiq';

const fmt = (n?: number) => (typeof n === 'number' ? Math.round(n).toLocaleString() : '—');

/** Live vidIQ keyword metrics and breakout videos for the selected niche (via Composio). */
export default function VidiqInsights({ niche }: { niche: string }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(null); setData(null);
    fetchVidiqInsights(niche, controller.signal)
      .then(setData)
      .catch((e) => { if (!controller.signal.aborted) setError({ message: e instanceof Error ? e.message : 'vidIQ xatosi', code: e instanceof VidiqError ? e.code : undefined }); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [niche]);

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="section-eyebrow">vidIQ jonli tahlil</p>
        {data && <span className="text-[11px] text-[var(--text-tertiary)]">Kalit so‘z: {data.keyword}</span>}
      </div>
      {loading && <p className="text-[13px] text-[var(--text-tertiary)] animate-pulse">vidIQ’dan jonli ma’lumot olinmoqda…</p>}
      {error && (
        <p className={`text-[13px] ${error.code === 'NOT_CONFIGURED' ? 'text-[var(--text-tertiary)]' : 'text-amber-300'}`}>{error.message}</p>
      )}
      {data && (
        <>
          {data.keywords.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-[var(--text-tertiary)] text-left">
                  <tr><th className="py-1 pr-3 font-medium">Kalit so‘z</th><th className="py-1 pr-3 font-medium">Qidiruv hajmi</th><th className="py-1 pr-3 font-medium">Raqobat</th><th className="py-1 font-medium">Umumiy ball</th></tr>
                </thead>
                <tbody>
                  {data.keywords.slice(0, 15).map((k) => (
                    <tr key={k.keyword} className="border-t border-white/[0.04] text-[var(--text-secondary)]">
                      <td className="py-1.5 pr-3 text-white">{k.keyword}</td><td className="py-1.5 pr-3">{fmt(k.volume)}</td><td className="py-1.5 pr-3">{fmt(k.competition)}</td><td className="py-1.5">{fmt(k.overall)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.outliers.length > 0 && (
            <div className="space-y-2">
              <p className="text-[12px] text-[var(--text-tertiary)]">Kanal o‘rtachasidan ancha ko‘p ko‘rilgan videolar (outlier)</p>
              {data.outliers.map((v) => (
                <a key={v.videoId} href={`https://www.youtube.com/watch?v=${v.videoId}`} target="_blank" rel="noopener noreferrer" className="flex items-start justify-between gap-3 py-1.5 border-b border-white/[0.04] last:border-0 hover:text-cyan-300">
                  <span className="text-[13px] text-white">{v.title}{v.channelTitle && <span className="text-[var(--text-tertiary)]"> · {v.channelTitle}</span>}</span>
                  <span className="shrink-0 text-[11px] text-[var(--text-tertiary)]">{fmt(v.views)} ko‘rish{typeof v.breakoutScore === 'number' ? ` · ${v.breakoutScore.toFixed(1)}x` : ''}</span>
                </a>
              ))}
            </div>
          )}
          {data.keywords.length === 0 && data.outliers.length === 0 && <p className="text-[13px] text-[var(--text-tertiary)]">vidIQ bu nisha uchun ma’lumot qaytarmadi.</p>}
          {data.notes.map((n) => <p key={n} className="text-[11px] text-[var(--text-tertiary)]">{n}</p>)}
          {data.errors.length > 0 && <p className="text-[11px] text-amber-300">Qisman: vidIQ so‘rovlaridan biri bajarilmadi.</p>}
        </>
      )}
    </div>
  );
}
