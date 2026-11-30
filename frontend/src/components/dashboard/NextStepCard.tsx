'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { ACCENT_DEFAULT } from './accents';

interface NextStepCardProps {
  title: ReactNode;
  desc?: ReactNode;
  cta: ReactNode;
  href: string;
  color?: string;
  icon?: ReactNode;
  delay?: number;
}

/**
 * Consistent "continue to the next module" CTA footer card.
 */
export default function NextStepCard({
  title,
  desc,
  cta,
  href,
  color = ACCENT_DEFAULT,
  icon,
  delay = 0.3,
}: NextStepCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] }}
      className="card-gradient-border card flex flex-col gap-4 py-5! sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-4">
        {icon && (
          <span
            className="icon-chip hidden min-[420px]:grid"
            style={{
              backgroundColor: `${color}17`,
              color,
              border: `1px solid ${color}2e`,
            }}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h4 className="text-[14px] font-semibold text-white">{title}</h4>
          {desc && <p className="mt-0.5 text-[12px] text-[var(--text-tertiary)]">{desc}</p>}
        </div>
      </div>
      <Link
        href={href}
        className="btn group/cta w-full shrink-0 sm:w-auto"
        style={{
          background: `linear-gradient(135deg, ${color}24, ${color}0d)`,
          border: `1px solid ${color}42`,
          color: '#fff',
        }}
      >
        <span>{cta}</span>
        <ArrowRight size={15} className="transition-transform duration-200 group-hover/cta:translate-x-0.5" />
      </Link>
    </motion.div>
  );
}
