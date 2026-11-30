'use client';

import { motion } from 'framer-motion';

interface SkeletonProps {
  className?: string;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
}

const roundedMap = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  full: 'rounded-full',
};

export function Skeleton({ className = '', rounded = 'lg' }: SkeletonProps) {
  return (
    <motion.div
      className={`skeleton ${roundedMap[rounded]} ${className}`}
      initial={{ opacity: 0.6 }}
      animate={{ opacity: [0.6, 1, 0.6] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
    />
  );
}

export function SkeletonText({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-2.5 ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={`h-3.5 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`}
          rounded="md"
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div className={`card space-y-4 ${className}`}>
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 shrink-0" rounded="xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/3" rounded="md" />
          <Skeleton className="h-3 w-1/2" rounded="md" />
        </div>
      </div>
      <SkeletonText lines={2} />
    </div>
  );
}

export function SkeletonStat({ className = '' }: { className?: string }) {
  return (
    <div className={`stat-card ${className}`}>
      <div className="flex items-center gap-4">
        <Skeleton className="h-11 w-11 shrink-0" rounded="xl" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-16" rounded="md" />
          <Skeleton className="h-3 w-20" rounded="md" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonVideoCard({ className = '' }: { className?: string }) {
  return (
    <div className={`card space-y-3 ${className}`}>
      <Skeleton className="w-full aspect-video" rounded="xl" />
      <Skeleton className="h-4 w-3/4" rounded="md" />
      <div className="flex gap-4">
        <Skeleton className="h-3 w-16" rounded="md" />
        <Skeleton className="h-3 w-16" rounded="md" />
      </div>
    </div>
  );
}

/** Full-page loading skeleton for dashboard sections */
export function PageSkeleton({ title = true }: { title?: boolean }) {
  return (
    <motion.div
      className="max-w-5xl space-y-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {title && (
        <div className="space-y-2">
          <Skeleton className="h-3 w-16" rounded="md" />
          <Skeleton className="h-7 w-48" rounded="md" />
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </motion.div>
  );
}
