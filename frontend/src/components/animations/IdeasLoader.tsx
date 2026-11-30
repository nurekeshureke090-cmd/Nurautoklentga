'use client';

/**
 * Ideas Loader: Light bulbs sparking with idea particles
 * Visual metaphor: creative ideas being generated and scored
 */
export default function IdeasLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-44 h-44">
        {/* Main lightbulb */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative">
            {/* Bulb glow */}
            <div className="absolute -inset-8 rounded-full bg-gradient-to-br from-yellow-400/20 to-orange-500/10 blur-xl animate-pulse" />
            
            {/* Bulb shape */}
            <div className="relative w-16 h-20 rounded-t-full bg-gradient-to-b from-yellow-300 to-amber-500 shadow-[0_0_30px_rgba(250,204,21,0.4)]" style={{ animation: 'pulse-ring 2s ease-in-out infinite' }}>
              {/* Filament */}
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-6 h-8">
                <div className="w-full h-full border-2 border-amber-200/60 rounded-full" style={{ clipPath: 'polygon(30% 0%, 70% 0%, 100% 50%, 70% 100%, 30% 100%, 0% 50%)' }} />
              </div>
              {/* Base */}
              <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-10 h-4 bg-gradient-to-b from-gray-300 to-gray-500 rounded-b-md" />
            </div>
          </div>
        </div>

        {/* Sparking idea particles */}
        {[...Array(8)].map((_, i) => {
          const angle = (i / 8) * Math.PI * 2;
          const radius = 70;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              style={{
                left: `calc(50% + ${x}px)`,
                top: `calc(50% + ${y}px)`,
                background: i % 2 === 0 ? '#fbbf24' : '#f59e0b',
                boxShadow: `0 0 8px ${i % 2 === 0 ? 'rgba(251,191,36,0.6)' : 'rgba(245,158,11,0.6)'}`,
                animation: `pulse-ring ${1.5 + i * 0.2}s ease-in-out infinite`,
                animationDelay: `${i * 0.15}s`,
                transform: 'translate(-50%, -50%)',
              }}
            />
          );
        })}

        {/* Orbiting sparkles */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-36 h-36 rounded-full border border-yellow-500/20" style={{ animation: 'spin 8s linear infinite' }} />
          <div className="absolute w-1.5 h-1.5 rounded-full bg-yellow-400" style={{ animation: 'orbit 8s linear infinite', left: '50%', top: '50%' }} />
        </div>
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-amber-300 animate-pulse">Generating Video Ideas</p>
        <p className="text-sm text-gray-400">Creating viral concepts and scoring opportunities...</p>
      </div>

      {/* Score counter animation */}
      <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-amber-900/30 border border-amber-500/20">
        <span className="text-xs text-amber-300">Ideas</span>
        <div className="flex gap-1">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="w-1 h-1 rounded-full bg-amber-400"
              style={{
                animation: 'wave 1.4s ease-in-out infinite',
                animationDelay: `${i * 0.25}s`,
              }}
            />
          ))}
        </div>
        <span className="text-xs text-amber-400 font-mono">scoring</span>
      </div>
    </div>
  );
}
