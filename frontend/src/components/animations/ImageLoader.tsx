'use client';

/**
 * Image Loader: film-frame mosaic with a scanning light bar
 * Visual metaphor: a cinematic still being rendered frame by frame
 */

interface ImageLoaderProps {
  title?: string;
  desc?: string;
  /** Number of stills being generated — drives the trailing dots */
  parts?: number;
}

export default function ImageLoader({
  title = 'Kadrlar yaratilmoqda',
  desc = 'Har bir kadr alohida generatsiya qilinadi — bu 1–2 daqiqa vaqt olishi mumkin.',
  parts = 0,
}: ImageLoaderProps) {
  const frames = [0, 1, 2, 3].map((i) => ({
    delay: i * 0.28,
    hue: 250 + i * 22,
    label: parts > i ? `Kadr ${String(i + 1).padStart(2, '0')}` : `Kadr ${String(i + 1).padStart(2, '0')}`,
  }));

  return (
    <div className="flex flex-col items-center justify-center gap-7 py-12">
      {/* Frame mosaic */}
      <div className="grid w-full max-w-md grid-cols-2 gap-3">
        {frames.map((frame) => (
          <div
            key={frame.label}
            className="relative aspect-video overflow-hidden rounded-xl border border-white/[0.07]"
            style={{
              background: `linear-gradient(135deg, hsl(${frame.hue},45%,13%), hsl(${frame.hue + 40},55%,7%))`,
              animation: `float 3.4s ease-in-out ${frame.delay}s infinite`,
            }}
          >
            {/* shimmer sweep */}
            <div
              className="absolute inset-0 opacity-30"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.16) 45%, transparent 90%)',
                backgroundSize: '200% 100%',
                animation: `shimmer 1.9s ease-in-out ${frame.delay}s infinite`,
              }}
            />
            {/* scanning bar */}
            <div
              className="absolute left-0 right-0 h-px bg-cyan-300/60"
              style={{ top: '50%', animation: `pulse-soft 1.3s ease-in-out ${frame.delay}s infinite` }}
            />
            <span className="absolute bottom-2 left-2.5 font-mono text-[10px] text-white/45">
              {frame.label}
            </span>
          </div>
        ))}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-violet-300 animate-pulse">{title}</p>
        <p className="max-w-md text-sm text-gray-400">{desc}</p>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-violet-500/20 bg-violet-500/[0.06] px-4 py-2">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-violet-300" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="6" width="18" height="14" rx="2" />
          <circle cx="12" cy="13" r="3.4" />
          <path d="M8.5 6l1.4-2h4.2L15.5 6" />
        </svg>
        <span className="text-xs font-medium text-violet-300/90">
          {parts > 0 ? `${parts} kadr · Gemini rasm modeli` : 'Gemini rasm modeli'} ···
        </span>
        <span className="flex gap-1">
          {Array.from({ length: Math.min(Math.max(parts, 4), 6) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-violet-400"
              style={{ opacity: 0.35, animation: `pulse-soft 1.4s ease-in-out ${(i * 0.18).toFixed(2)}s infinite` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
