'use client';

import { useEffect, useState } from 'react';

export type UploadPhase = 'preparing' | 'uploading' | 'finalizing';

/**
 * Upload Loader: rocket-ready YouTube play button with a live transfer meter.
 * Visual metaphor: the video travelling from the studio to YouTube servers.
 *
 * Progress endi yuklashning HAQIQIY holatini ko'rsatadi:
 *  - preparing:  backend sessiyani ochmoqda (0%)
 *  - uploading:  brauzerdan Google'ga baytlar ketmoqda (real %)
 *  - finalizing: barcha baytlar yetib bordi, YouTube video registriyapti (100%)
 *  - etaSeconds: tezlikdan baholangan qolgan vaqt
 */
export default function UploadLoader({
  title = "YouTube'ga yuklanmoqda",
  desc = 'Video to‘g‘ridan-to‘g‘ri Google serverlariga ko‘chirilmoqda.',
  /** 0..100 — real progress (uploadApi.upload tomonidan hisoblanadi) */
  progress = 0,
  phase,
  etaSeconds,
}: {
  title?: string;
  desc?: string;
  progress?: number;
  phase?: UploadPhase;
  etaSeconds?: number | null;
}) {
  const value = Math.min(100, Math.max(0, Math.round(progress)));
  const done = value >= 100;

  const phaseLabel =
    phase === 'preparing'
      ? 'Sessiya ochilmoqda…'
      : phase === 'finalizing' || done
        ? 'YouTube video registriyapti…'
        : 'Ko‘chirilmoqda';

  function formatEta(seconds: number): string {
    if (seconds < 60) return `~${Math.max(1, Math.round(seconds))} sekund`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `~${minutes} daqiqa`;
    const hours = Math.floor(minutes / 60);
    return `~${hours} soat ${minutes % 60} daqiqa`;
  }

  return (
    <div className="flex flex-col items-center justify-center gap-8 py-12">
      {/* Studio → YouTube transfer visual */}
      <div className="relative flex w-full max-w-sm items-center justify-between px-2">
        <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-gray-800/80 shadow-lg">
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-pink-300" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="6" width="18" height="14" rx="2" />
            <path d="M10 10.2l5 2.8-5 2.8z" fill="currentColor" stroke="none" />
          </svg>
        </div>

        {/* Travelling packet */}
        <div className="relative mx-3 h-[3px] flex-1 overflow-visible rounded bg-white/[0.07]">
          <span
            className="absolute -top-[5px] h-3 w-3 rounded-full bg-red-500 shadow-[0_0_14px_4px_rgba(239,68,68,0.55)]"
            style={{ animation: 'upload-travel 1.6s ease-in-out infinite' }}
          />
          <span className="absolute inset-0 rounded bg-gradient-to-r from-pink-500/40 via-red-500/40 to-red-500/40 opacity-60" />
        </div>

        <div
          className="grid h-14 w-14 place-items-center rounded-2xl border border-red-500/25 bg-red-500/10 shadow-lg"
          style={{ animation: 'pulse-soft 2s ease-in-out infinite' }}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-red-400" fill="currentColor">
            <path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8zM9.8 15.3V8.7L15.4 12l-5.6 3.3z" />
          </svg>
        </div>
      </div>

      {/* Transfer meter — real progress */}
      <div className="w-full max-w-md space-y-2">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-pink-500 via-red-500 to-red-400 transition-[width] duration-500 ease-out"
            style={{ width: `${value}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-gray-500">
          <span>{phaseLabel}</span>
          <span className="font-mono tabular">{value}%</span>
        </div>
        {etaSeconds != null && !done && phase === 'uploading' && (
          <p className="text-center text-[11px] text-gray-500">
            Qolgan vaqt: {formatEta(etaSeconds)}
          </p>
        )}
      </div>

      <div className="text-center space-y-2">
        <p className="animate-pulse text-lg font-semibold text-red-300">{title}</p>
        <p className="max-w-md text-sm text-gray-400">{desc}</p>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/[0.06] px-4 py-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-70" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-400" />
        </span>
        <span className="text-xs font-medium text-red-300/90">Google serverlariga yo&lsquo;lda &middot;&middot;&middot;</span>
      </div>
    </div>
  );
}
