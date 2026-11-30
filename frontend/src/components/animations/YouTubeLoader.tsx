'use client';

/**
 * YouTube Loader: Play button with connection waves
 * Visual metaphor: connecting to YouTube and syncing data
 */
export default function YouTubeLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-40 h-40">
        {/* Outer waves */}
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="absolute inset-0 flex items-center justify-center"
            style={{ animation: `pulse-ring ${2 + i * 0.5}s ease-in-out infinite`, animationDelay: `${i * 0.4}s` }}
          >
            <div
              className="rounded-full border border-red-500/20"
              style={{ width: `${100 + i * 20}px`, height: `${100 + i * 20}px` }}
            />
          </div>
        ))}

        {/* Center play button */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-red-500 to-red-700 shadow-[0_0_30px_rgba(239,68,68,0.4)] flex items-center justify-center" style={{ animation: 'float 3s ease-in-out infinite' }}>
            {/* Play triangle */}
            <div className="w-0 h-0 ml-1" style={{ borderLeft: '14px solid white', borderTop: '9px solid transparent', borderBottom: '9px solid transparent' }} />
          </div>
        </div>

        {/* Orbiting data dots */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-28 h-28 rounded-full border border-red-500/10" style={{ animation: 'spin 4s linear infinite' }} />
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3 h-3 rounded-full bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.6)]" style={{ animation: 'orbit 4s linear infinite', left: '50%', top: '50%' }} />
        </div>

        {/* Connection status dots */}
        {[...Array(4)].map((_, i) => {
          const angle = (i / 4) * Math.PI * 2 - Math.PI / 2;
          const r = 55;
          return (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full bg-red-400/60"
              style={{
                left: `calc(50% + ${Math.cos(angle) * r}px)`,
                top: `calc(50% + ${Math.sin(angle) * r}px)`,
                transform: 'translate(-50%, -50%)',
                animation: `pulse-ring 1.5s ease-in-out infinite`,
                animationDelay: `${i * 0.3}s`,
              }}
            />
          );
        })}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-red-300 animate-pulse">Connecting YouTube</p>
        <p className="text-sm text-gray-400">Syncing channel data and permissions...</p>
      </div>

      {/* Connection status */}
      <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-red-900/30 border border-red-500/20">
        <div className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
        <span className="text-xs text-red-300">Establishing connection...</span>
      </div>
    </div>
  );
}
