'use client';

/**
 * AI Analysis Loader: Neural network nodes with flowing data
 * Visual metaphor: AI brain processing and analyzing data
 */
export default function AnalysisLoader() {
  const nodes = [
    { x: 50, y: 20, delay: 0, size: 'w-3 h-3' },
    { x: 25, y: 45, delay: 0.3, size: 'w-2.5 h-2.5' },
    { x: 75, y: 45, delay: 0.6, size: 'w-2.5 h-2.5' },
    { x: 35, y: 75, delay: 0.9, size: 'w-2 h-2' },
    { x: 65, y: 75, delay: 1.2, size: 'w-2 h-2' },
    { x: 50, y: 50, delay: 0.15, size: 'w-4 h-4' },
  ];

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="relative w-48 h-48">
        {/* Connection lines */}
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 200 200">
          {/* Lines from center to outer nodes */}
          <line x1="100" y1="100" x2="100" y2="40" stroke="url(#grad1)" strokeWidth="1" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" repeatCount="indefinite" />
          </line>
          <line x1="100" y1="100" x2="50" y2="90" stroke="url(#grad1)" strokeWidth="1" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" begin="0.3s" repeatCount="indefinite" />
          </line>
          <line x1="100" y1="100" x2="150" y2="90" stroke="url(#grad1)" strokeWidth="1" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" begin="0.6s" repeatCount="indefinite" />
          </line>
          <line x1="100" y1="100" x2="70" y2="150" stroke="url(#grad2)" strokeWidth="1" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" begin="0.9s" repeatCount="indefinite" />
          </line>
          <line x1="100" y1="100" x2="130" y2="150" stroke="url(#grad2)" strokeWidth="1" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" begin="1.2s" repeatCount="indefinite" />
          </line>
          {/* Cross connections */}
          <line x1="100" y1="40" x2="50" y2="90" stroke="#7c3aed" strokeWidth="0.5" opacity="0.2">
            <animate attributeName="opacity" values="0.1;0.3;0.1" dur="3s" repeatCount="indefinite" />
          </line>
          <line x1="100" y1="40" x2="150" y2="90" stroke="#7c3aed" strokeWidth="0.5" opacity="0.2">
            <animate attributeName="opacity" values="0.1;0.3;0.1" dur="3s" begin="0.5s" repeatCount="indefinite" />
          </line>
          <line x1="50" y1="90" x2="70" y2="150" stroke="#a855f7" strokeWidth="0.5" opacity="0.2">
            <animate attributeName="opacity" values="0.1;0.3;0.1" dur="3s" begin="1s" repeatCount="indefinite" />
          </line>
          <line x1="150" y1="90" x2="130" y2="150" stroke="#a855f7" strokeWidth="0.5" opacity="0.2">
            <animate attributeName="opacity" values="0.1;0.3;0.1" dur="3s" begin="1.5s" repeatCount="indefinite" />
          </line>
          <defs>
            <linearGradient id="grad1" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#ec4899" />
            </linearGradient>
            <linearGradient id="grad2" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
        </svg>

        {/* Nodes */}
        {nodes.map((node, i) => (
          <div
            key={i}
            className={`absolute rounded-full ${node.size} ${i === 5 ? 'bg-gradient-to-br from-violet-400 to-purple-600 shadow-[0_0_20px_rgba(139,92,246,0.6)]' : 'bg-gradient-to-br from-purple-400 to-fuchsia-500 shadow-[0_0_12px_rgba(168,85,247,0.5)]'}`}
            style={{
              left: `${node.x}%`,
              top: `${node.y}%`,
              transform: 'translate(-50%, -50%)',
              animation: `pulse-ring 2s ease-in-out infinite`,
              animationDelay: `${node.delay}s`,
            }}
          />
        ))}

        {/* Data flow particles */}
        {[...Array(3)].map((_, i) => (
          <div
            key={`flow-${i}`}
            className="absolute w-1 h-1 rounded-full bg-violet-400"
            style={{
              left: '50%',
              top: '50%',
              animation: `orbit ${2 + i}s linear infinite`,
              animationDelay: `${i * 0.7}s`,
            }}
          />
        ))}
      </div>

      <div className="text-center space-y-2">
        <p className="text-lg font-semibold text-violet-300 animate-pulse">AI Analyzing Market</p>
        <p className="text-sm text-gray-400">Tanlangan AI tadqiqot ma’lumotlarini tahlil qilmoqda...</p>
      </div>

      {/* Typing indicator */}
      <div className="flex items-center gap-1 px-4 py-2 rounded-full bg-violet-900/30 border border-violet-500/20">
        <span className="text-xs text-violet-300 mr-2">AI thinking</span>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-violet-400"
            style={{
              animation: 'wave 1.2s ease-in-out infinite',
              animationDelay: `${i * 0.15}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
