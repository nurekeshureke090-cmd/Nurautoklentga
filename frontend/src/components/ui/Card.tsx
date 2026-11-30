'use client';

import { type ReactNode } from 'react';
import { clsx } from 'clsx';

interface CardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  glow?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export default function Card({ children, className, hover = false, glow = false, onClick, style }: CardProps) {
  return (
    <div
      onClick={onClick}
      style={style}
      className={clsx(
        'rounded-2xl border border-gray-800/50 bg-gray-900/60 backdrop-blur-sm p-6 transition-all duration-300',
        hover && 'hover:border-violet-500/30 hover:bg-gray-800/60 hover:shadow-xl hover:shadow-violet-500/5 cursor-pointer hover:-translate-y-0.5',
        glow && 'hover:shadow-[0_0_30px_rgba(124,58,237,0.15)]',
        onClick && 'cursor-pointer',
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('mb-4', className)}>{children}</div>;
}

export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={clsx('text-lg font-semibold text-white', className)}>{children}</h3>;
}

export function CardDescription({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={clsx('text-sm text-gray-400 mt-1', className)}>{children}</p>;
}

export function CardContent({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function CardFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('mt-4 pt-4 border-t border-gray-800/50', className)}>{children}</div>;
}
