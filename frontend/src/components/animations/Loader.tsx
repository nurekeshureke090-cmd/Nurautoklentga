'use client';

import { type ReactNode } from 'react';

/**
 * Generic spinner loader
 */
export function Spinner({ size = 'md', color = 'violet' }: { size?: 'sm' | 'md' | 'lg'; color?: string }) {
  const sizeMap = { sm: 'w-4 h-4', md: 'w-8 h-8', lg: 'w-12 h-12' };
  const colorMap: Record<string, string> = {
    violet: 'border-t-violet-500',
    cyan: 'border-t-cyan-500',
    emerald: 'border-t-emerald-500',
    amber: 'border-t-amber-500',
    red: 'border-t-red-500',
  };
  return (
    <div className={`${sizeMap[size]} animate-spin rounded-full border-2 border-white/15 ${colorMap[color] ?? colorMap.violet}`} aria-label="Loading" role="status" />
  );
}

/**
 * Full-page loading overlay
 */
export function PageLoader({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0a0a0f]/90 px-6 backdrop-blur-md" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="relative w-14 h-14" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border-2 border-violet-500/30" style={{ animation: 'spin 1.5s linear infinite' }} />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-violet-500" style={{ animation: 'spin 1s linear infinite' }} />
          <div className="absolute inset-2 rounded-full border-2 border-transparent border-t-purple-400" style={{ animation: 'spin 0.8s linear infinite reverse' }} />
        </div>
        <p className="text-sm text-gray-300 animate-pulse">{message}</p>
      </div>
    </div>
  );
}

/**
 * Skeleton loader for content placeholders
 */
export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`bg-gray-800/50 rounded-lg animate-pulse ${className}`} style={style} />
  );
}

/**
 * Card skeleton
 */
export function CardSkeleton() {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-6 space-y-4">
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <div className="flex gap-2 pt-2">
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
    </div>
  );
}

/**
 * Table skeleton
 */
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-full" />
      {[...Array(rows)].map((_, i) => (
        <Skeleton key={i} className="h-8 w-full" style={{ animationDelay: `${i * 100}ms` }} />
      ))}
    </div>
  );
}

/**
 * Pipeline step progress indicator
 */
export function StepProgress({ currentStep, totalSteps, labels }: { currentStep: number; totalSteps: number; labels: string[] }) {
  return (
    <div className="flex items-center gap-2">
      {[...Array(totalSteps)].map((_, i) => (
        <div key={i} className="flex items-center">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-500 ${
              i < currentStep
                ? 'bg-violet-600 text-white shadow-[0_0_12px_rgba(124,58,237,0.4)]'
                : i === currentStep
                ? 'bg-violet-500/30 text-violet-300 border-2 border-violet-500 animate-pulse'
                : 'bg-gray-800 text-gray-500 border border-gray-700'
            }`}
          >
            {i < currentStep ? '✓' : i + 1}
          </div>
          {i < totalSteps - 1 && (
            <div
              className={`w-8 h-0.5 transition-all duration-500 ${
                i < currentStep ? 'bg-violet-600' : 'bg-gray-800'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Error display
 */
export function ErrorDisplay({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12">
      <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
        <span className="text-2xl">⚠️</span>
      </div>
      <div className="text-center">
        <p className="text-red-400 font-medium">{message}</p>
        <p className="text-sm text-gray-500 mt-1">Something went wrong</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm hover:bg-red-500/20 transition-colors"
        >
          Try Again
        </button>
      )}
    </div>
  );
}
