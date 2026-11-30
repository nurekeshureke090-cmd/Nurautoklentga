'use client';

import type { ReactNode } from 'react';
import { ACCENT_DEFAULT } from './accents';

interface StepHeaderProps {
  /** Small uppercase eyebrow text, e.g. "1-QADAM", "TADQIQOT TUGADI" */
  kicker?: string;
  /** Two-digit index chip, e.g. "01" */
  step?: string;
  title: ReactNode;
  desc?: ReactNode;
  actions?: ReactNode;
  color?: string;
}

/**
 * Consistent section header for every dashboard module page.
 */
export default function StepHeader({ kicker, step, title, desc, actions, color = ACCENT_DEFAULT }: StepHeaderProps) {
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-2xl">
        {kicker && (
          <div className="mb-3 flex items-center gap-2.5">
            {step && (
              <span
                className="step-num"
                style={{ background: `${color}1f`, color, border: `1px solid ${color}38`, boxShadow: `0 0 12px ${color}2e` }}
              >
                {step}
              </span>
            )}
            <span className="kicker" style={{ color }}>
              {kicker}
            </span>
          </div>
        )}
        <h2 className="section-title">{title}</h2>
        {desc && <p className="section-desc">{desc}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
