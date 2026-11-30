'use client';

import type { ReactNode } from 'react';
import { ACCENT_DEFAULT } from './accents';

interface StatTileProps {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  color?: string;
  sub?: ReactNode;
  className?: string;
}

/**
 * Modern stat tile used on dashboard overview and module pages.
 * Every piece of information is rendered as plain text — no HTML injection.
 */
export default function StatTile({
  icon,
  value,
  label,
  color = ACCENT_DEFAULT,
  sub,
  className = '',
}: StatTileProps) {
  return (
    <div className={`stat-card group relative min-w-0 overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="stat-value tabular">{value}</p>
          <p className="stat-label">{label}</p>
          {sub && <p className="mt-1 text-[11px] leading-snug text-[var(--text-tertiary)]">{sub}</p>}
        </div>
        <span
          className="icon-chip"
          style={{
            backgroundColor: `${color}1a`,
            color,
            border: `1px solid ${color}2e`,
            boxShadow: `0 0 24px ${color}30, 0 6px 18px ${color}14`,
          }}
        >
          {icon}
        </span>
      </div>
    </div>
  );
}
