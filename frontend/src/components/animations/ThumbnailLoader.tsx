'use client';

/**
 * Thumbnail Loader: Color palette with painting effect
 * Visual metaphor: thumbnail being designed with colors and composition
 */
export default function ThumbnailLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-52 h-36">
        {/* Canvas frame */}
        <div className="absolute inset-0 rounded-lg border-2 border-gray-600/40 bg-gray-800/60 overflow-hidden shadow-2xl">
          {/* Color sweeps */}
          <div
            className="absolute inset-0 opacity-30"
            style={{
              background: 'linear-gradient(135deg, #7c3aed 0%, transparent 30%)',
              animation: 'fadeSlideUp 2s ease-in-out infinite alternate',
            }}
          />
          <div
            className="absolute inset-0 opacity-20"
            style={{
              background: 'linear-gradient(225deg, #ec4899 0%, transparent 30%)',
              animation: 'fadeSlideUp 2s ease-in-out infinite alternate',
              animationDelay: '0.5s',
            }}
          />
          <div
            className="absolute inset-0 opacity-20"
            style={{
              background: 'linear-gradient(45deg, #f59e0b 0%, transparent 30%)',
              animation: 'fadeSlideUp 2s ease-in-out infinite alternate',
              animationDelay: '1s',
            }}
          />

          {/* Grid lines (composition rule) */}
          <svg className="absolute inset-0 w-full h-full opacity-20">
            <line x1="33%" y1="0" x2="33%" y2="100%" stroke="white" strokeWidth="0.5" strokeDasharray="4 4" />
            <line x1="66%" y1="0" x2="66%" y2="100%" stroke="white" strokeWidth="0.5" strokeDasharray="4 4" />
            <line x1="0" y1="33%" x2="100%" y2="33%" stroke="white" strokeWidth="0.5" strokeDasharray="4 4" />
            <line x1="0" y1="66%" x2="100%" y2="66%" stroke="white" strokeWidth="0.5" strokeDasharray="4 4" />
          </svg>

          {/* Focus point */}
          <div
            className="absolute w-8 h-8 rounded-full border-2 border-white/40"
            style={{
              left: '33%',
              top: '33%',
              transform: 'translate(-50%, -50%)',
              animation: 'pulse-ring 2s ease-in-out infinite',
            }}
          >
            <div className="absolute inset-1 rounded-full border border-white/20" />
          </div>

          {/* Text overlay preview */}
          <div className="absolute bottom-3 left-3 right-3">
            <div className="h-3 w-24 bg-white/20 rounded-sm" style={{ animation: 'shimmer 1.5s ease-in-out infinite' }} />
            <div className="h-2 w-16 bg-white/10 rounded-sm mt-1" style={{ animation: 'shimmer 1.5s ease-in-out infinite', animationDelay: '0.3s' }} />
          </div>
        </div>

        {/* Color palette dots */}
        <div className="absolute -right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2">
          {['bg-violet-500', 'bg-pink-500', 'bg-amber-500', 'bg-emerald-500', 'bg-cyan-500'].map((color, i) => (
            <div
              key={i}
              className={`w-3 h-3 rounded-full ${color} shadow-lg`}
              style={{
                animation: 'scaleIn 0.5s ease-out forwards',
                animationDelay: `${i * 0.2}s`,
                opacity: 0,
              }}
            />
          ))}
        </div>

        {/* Paint brush effect */}
        <div
          className="absolute -left-3 top-1/2 -translate-y-1/2"
          style={{ animation: 'float 3s ease-in-out infinite' }}
        >
          <div className="w-6 h-1 bg-gradient-to-r from-violet-500 to-transparent rounded-full rotate-45" />
        </div>
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-pink-300 animate-pulse">Designing Thumbnail</p>
        <p className="text-sm text-gray-400">Creating visual concept with optimal composition...</p>
      </div>

      {/* Color loading bar */}
      <div className="w-48 h-1 rounded-full bg-gray-800 overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            background: 'linear-gradient(90deg, #7c3aed, #ec4899, #f59e0b, #7c3aed)',
            backgroundSize: '200% 100%',
            animation: 'shimmer 2s linear infinite',
            width: '100%',
          }}
        />
      </div>
    </div>
  );
}
