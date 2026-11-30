// Per-module accent colors used across the NurAuto Studio dashboard
export const ACCENTS = {
  red: '#fb7185',
  cyan: '#22d3ee',
  violet: '#a78bfa',
  amber: '#fbbf24',
  emerald: '#34d399',
  pink: '#f472b6',
} as const;

export type AccentKey = keyof typeof ACCENTS;

export const ACCENT_DEFAULT = ACCENTS.violet;

// Quick-stat tile colors — qizil, ko'k, sariq, yashil glow
export const STAT_COLORS = {
  red: '#ef4444',
  blue: '#3b82f6',
  yellow: '#eab308',
  green: '#22c55e',
} as const;
