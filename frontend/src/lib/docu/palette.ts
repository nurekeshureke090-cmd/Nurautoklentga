export const INK = "#100e0c";
export const PAPER = "#e7dcc6";
export const OCHRE = "#c4a15a";
export const TERRA = "#8c4a32";
export const BLOOD = "#6b1d2a";
export const OLIVE = "#5c6b3a";
export const SEA = "#2a3c48";
export const LAND = "#3e4650";

const CENTRAL = new Set(["276", "040", "380", "348", "792"]);
const ENTENTE = new Set(["250", "826", "643", "056", "688", "804", "372"]);
const DISPUTED = new Set(["616", "642", "100", "191", "070", "008", "807", "499", "703"]);

export function allianceFill(id: string): string {
  const key = id.padStart(3, "0");
  if (CENTRAL.has(key)) return OCHRE;
  if (ENTENTE.has(key)) return TERRA;
  if (DISPUTED.has(key)) return BLOOD;
  return OLIVE;
}

export function allianceDelay(id: string): number {
  const key = id.padStart(3, "0");
  if (CENTRAL.has(key)) return 0.05;
  if (ENTENTE.has(key)) return 0.28;
  if (DISPUTED.has(key)) return 0.48;
  return 0.62;
}
