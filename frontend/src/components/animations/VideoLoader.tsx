'use client';

/**
 * Video Loader: clapperboard + rendering progress strips
 * Visual metaphor: FFmpeg rendering segments and stitching them together
 */

interface VideoLoaderProps {
  title?: string;
  desc?: string;
  /** Number of parts being rendered — drives the trailing dots */
  parts?: number;
}

export default function VideoLoader({
  title = 'Video yig\u2019ilmoqda',
  desc = 'FFmpeg har bir qismni alohida render qiladi va birlashtiradi \u2014 bir necha daqiqa olishi mumkin.',
  parts = 0,
}: VideoLoaderProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-7 py-12">
      {/* Clapperboard */}
      <div className="relative w-56">
        <div
          className="flex h-9 items-center gap-1.5 overflow-hidden rounded-t-lg border border-white/10 bg-gradient-to-r from-pink-500/25 to-violet-500/25 px-2"
          style={{ animation: 'float 3.2s ease-in-out infinite' }}
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <span key={i} className="h-5 w-4 skew-x-[-18deg] rounded-[3px] bg-white/12" />
          ))}
        </div>
        <div className="grid h-24 place-items-center rounded-b-lg border border-t-0 border-white/10 bg-gradient-to-b from-gray-800/70 to-gray-900/80">
          <svg viewBox="0 0 24 24" className="h-9 w-9 text-pink-300" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="6" width="18" height="14" rx="2" />
            <path d="M10 10.2l5 2.8-5 2.8z" fill="currentColor" stroke="none" />
          </svg>
        </div>
      </div>

      {/* Segment timeline */}
      <div className="flex w-full max-w-md items-end gap-1" aria-hidden="true">
        {Array.from({ length: 20 }).map((_, i) => (
          <span
            key={i}
            className="flex-1 rounded-t bg-gradient-to-t from-pink-500/50 to-violet-400/60"
            style={{
              height: `${18 + ((i * 7) % 26)}px`,
              transformOrigin: 'bottom',
              animation: `pulse-soft 1.5s ease-in-out ${(i * 0.07).toFixed(2)}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-pink-300 animate-pulse">{title}</p>
        <p className="max-w-md text-sm text-gray-400">{desc}</p>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-pink-500/20 bg-pink-500/[0.06] px-4 py-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-400 opacity-70" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-pink-400" />
        </span>
        <span className="text-xs font-medium text-pink-300/90">
          {parts > 0 ? `${parts} ${'qism render qilinmoqda'}` : 'FFmpeg render'} ···
        </span>
      </div>
    </div>
  );
}
