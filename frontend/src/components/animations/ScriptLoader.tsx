'use client';

/**
 * Script Loader: Typewriter effect with flowing text lines
 * Visual metaphor: script being written line by line
 */
export default function ScriptLoader() {
  const lines = [
    { width: '80%', delay: 0, color: 'bg-violet-400' },
    { width: '65%', delay: 0.3, color: 'bg-purple-400' },
    { width: '90%', delay: 0.6, color: 'bg-fuchsia-400' },
    { width: '50%', delay: 0.9, color: 'bg-pink-400' },
    { width: '75%', delay: 1.2, color: 'bg-violet-300' },
    { width: '60%', delay: 1.5, color: 'bg-purple-300' },
    { width: '85%', delay: 1.8, color: 'bg-fuchsia-300' },
    { width: '40%', delay: 2.1, color: 'bg-pink-300' },
  ];

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-52 h-40">
        {/* Scroll/document */}
        <div className="absolute inset-0 bg-gradient-to-b from-gray-800/80 to-gray-900/80 rounded-xl border border-purple-500/20 shadow-xl overflow-hidden">
          {/* Header bar */}
          <div className="h-6 bg-gray-700/50 border-b border-gray-600/30 flex items-center px-3 gap-1.5">
            <div className="w-2 h-2 rounded-full bg-red-400/60" />
            <div className="w-2 h-2 rounded-full bg-yellow-400/60" />
            <div className="w-2 h-2 rounded-full bg-green-400/60" />
          </div>

          {/* Text lines */}
          <div className="p-3 space-y-2">
            {lines.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-[8px] text-gray-500 font-mono w-3">{i + 1}</span>
                <div
                  className={`h-1.5 ${line.color}/40 rounded-full`}
                  style={{
                    width: line.width,
                    animation: 'shimmer 2s ease-in-out infinite',
                    animationDelay: `${line.delay}s`,
                  }}
                />
              </div>
            ))}

            {/* Blinking cursor */}
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[8px] text-gray-500 font-mono w-3">9</span>
              <div className="w-2 h-3 bg-purple-400" style={{ animation: 'blink 1s step-end infinite' }} />
            </div>
          </div>
        </div>

        {/* Floating quill icon effect */}
        <div className="absolute -right-2 top-8" style={{ animation: 'float 3s ease-in-out infinite' }}>
          <div className="w-3 h-3 bg-gradient-to-br from-purple-400 to-violet-600 rounded-sm rotate-45 shadow-[0_0_10px_rgba(139,92,246,0.5)]" />
        </div>
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-purple-300 animate-pulse">Writing Your Script</p>
        <p className="text-sm text-gray-400">Generating professional video script with timecodes...</p>
      </div>

      {/* Word counter animation */}
      <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-purple-900/30 border border-purple-500/20">
        <div className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping" />
        <span className="text-xs text-purple-300 font-mono">
          <span className="animate-pulse">Writing</span> ···
        </span>
      </div>
    </div>
  );
}
