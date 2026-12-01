// Per-module accent colors used across the NurAuto Studio dashboard
// Sariq/Oltin — ShumTube uslubi (yagona brend rangi)
export const ACCENTS = {
  red: '#facc15',
  cyan: '#facc15',
  violet: '#facc15',
  amber: '#facc15',
  emerald: '#facc15',
  pink: '#facc15',
} as const;

export type AccentKey = keyof typeof ACCENTS;

export const ACCENT_DEFAULT = ACCENTS.violet;

// Quick-stat tile colors — sariq brend
export const STAT_COLORS = {
  red: '#facc15',
  blue: '#facc15',
  yellow: '#facc15',
  green: '#facc15',
} as const;
