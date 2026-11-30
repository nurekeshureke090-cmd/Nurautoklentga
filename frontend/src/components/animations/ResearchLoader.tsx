'use client';

/**
 * Research Loader: Orbiting atoms around a pulsing core
 * Visual metaphor: data points being collected and analyzed
 */
export default function ResearchLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-40 h-40">
        {/* Central pulsing core */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 animate-pulse shadow-[0_0_40px_rgba(6,182,212,0.5)]" />
        </div>

        {/* Orbit ring 1 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-32 h-32 rounded-full border border-cyan-500/30" style={{ animation: 'spin 6s linear infinite' }} />
          <div className="absolute w-3 h-3 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)]" style={{ animation: 'orbit 6s linear infinite' }} />
        </div>

        {/* Orbit ring 2 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-24 h-24 rounded-full border border-purple-500/30" style={{ animation: 'spin 4s linear infinite reverse' }} />
          <div className="absolute w-2.5 h-2.5 rounded-full bg-purple-400 shadow-[0_0_12px_rgba(192,132,252,0.8)]" style={{ animation: 'orbit 4s linear infinite reverse' }} />
        </div>

        {/* Orbit ring 3 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border border-pink-500/30" style={{ animation: 'spin 3s linear infinite' }} />
          <div className="absolute w-2 h-2 rounded-full bg-pink-400 shadow-[0_0_12px_rgba(244,114,182,0.8)]" style={{ animation: 'orbit 3s linear infinite' }} />
        </div>

        {/* Floating particles */}
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 rounded-full bg-white/40"
            style={{
              top: `${20 + Math.sin(i * 1.2) * 35}%`,
              left: `${20 + Math.cos(i * 1.2) * 35}%`,
              animation: `float ${2 + i * 0.3}s ease-in-out infinite`,
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-cyan-300 animate-pulse">Collecting Research Data</p>
        <p className="text-sm text-gray-400">Analyzing competitor channels and trending videos...</p>
      </div>

      {/* Progress dots */}
      <div className="flex gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="w-2 h-2 rounded-full bg-cyan-500"
            style={{
              animation: 'wave 1.4s ease-in-out infinite',
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
