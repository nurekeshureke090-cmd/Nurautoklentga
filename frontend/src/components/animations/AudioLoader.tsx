'use client';

/**
 * Audio Loader: equaliser bars + pulsing microphone
 * Visual metaphor: a script being narrated, part by part
 *
 * Bars reuse the global `wave` keyframes (scaleY pulse) from globals.css.
 */

interface EqualizerProps {
  bars?: number;
  color?: string;
  active?: boolean;
  height?: number;
  barWidth?: number;
}

/** Small animated equaliser — used both in the loader and next to audio players */
export function Equalizer({
  bars = 5,
  color = '#22d3ee',
  active = true,
  height = 18,
  barWidth = 3,
}: EqualizerProps) {
  return (
    <span className="inline-flex items-end gap-[3px]" style={{ height }} aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          style={{
            width: barWidth,
            height: '100%',
            borderRadius: 999,
            background: color,
            transformOrigin: 'bottom',
            transform: 'scaleY(0.35)',
            opacity: active ? 1 : 0.3,
            transition: 'opacity 0.25s ease',
            animation: active
              ? `wave ${(0.7 + (i % 4) * 0.17).toFixed(2)}s ease-in-out ${(i * 0.08).toFixed(2)}s infinite`
              : undefined,
          }}
        />
      ))}
    </span>
  );
}

interface AudioLoaderProps {
  title?: string;
  desc?: string;
  /** Number of script parts being narrated — drives the trailing dots */
  parts?: number;
}

export default function AudioLoader({
  title = 'Ovoz yaratilmoqda',
  desc = 'Har bir qism alohida sintez qilinadi — bu 30–90 soniya vaqt olishi mumkin.',
  parts = 0,
}: AudioLoaderProps) {
  const total = Math.max(parts, 6);

  return (
    <div className="flex flex-col items-center justify-center gap-7 py-14">
      {/* Microphone with pulse rings */}
      <div className="relative grid h-40 w-40 place-items-center">
        <span
          className="absolute inset-0 rounded-full border border-cyan-400/25"
          style={{ animation: 'pulse-ring 2.4s ease-in-out infinite' }}
        />
        <span
          className="absolute inset-5 rounded-full border border-cyan-400/20"
          style={{ animation: 'pulse-ring 2.4s ease-in-out 0.4s infinite' }}
        />
        <span
          className="absolute inset-10 rounded-full border border-cyan-400/15"
          style={{ animation: 'pulse-ring 2.4s ease-in-out 0.8s infinite' }}
        />

        <div className="relative grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-cyan-500/25 to-violet-500/20 text-cyan-300 shadow-[0_0_40px_rgba(34,211,238,0.25)]">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <path d="M12 18v3" />
          </svg>
        </div>
      </div>

      {/* Waveform */}
      <div className="flex h-14 items-end gap-1.5">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-gradient-to-t from-cyan-500/70 to-violet-400/80"
            style={{
              height: '100%',
              transformOrigin: 'bottom',
              transform: 'scaleY(0.3)',
              animation: `wave ${(0.6 + (i % 5) * 0.14).toFixed(2)}s ease-in-out ${(i * 0.05).toFixed(2)}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-cyan-300 animate-pulse">{title}</p>
        <p className="max-w-md text-sm text-gray-400">{desc}</p>
      </div>

      {/* Part progress dots */}
      <div className="flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/[0.06] px-4 py-2">
        <Equalizer bars={4} color="#22d3ee" height={14} />
        <span className="text-xs font-medium text-cyan-300/90">
          {parts > 0 ? `${parts} qism · sintez jarayonda` : 'Sintez jarayonda'} ···
        </span>
        <span className="flex gap-1">
          {Array.from({ length: Math.min(total, 6) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-cyan-400"
              style={{ opacity: 0.35, animation: `pulse-soft 1.4s ease-in-out ${(i * 0.18).toFixed(2)}s infinite` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
