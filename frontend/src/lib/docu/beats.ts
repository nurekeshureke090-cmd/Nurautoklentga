export type BeatKind = "flash" | "polaroid" | "cutouts" | "chapter" | "map" | "archive" | "ship";
export type MapPhase = "fill" | "scroll" | "arrows" | "front" | "pin" | "losses";

export type Beat = {
  id: string;
  kind: BeatKind;
  sec: number;
  recipe: 1 | 2 | 3 | 4 | 5;
  phase?: MapPhase;
  title?: string;
  sub?: string;
  caption?: string;
};

export function beatAt(t: number, beats: Beat[]): { beat: Beat; local: number; index: number } {
  const total = beats.reduce((n, b) => n + b.sec, 0);
  const loop = ((t % total) + total) % total;
  let acc = 0;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i]!;
    if (loop < acc + b.sec) return { beat: b, local: (loop - acc) / b.sec, index: i };
    acc += b.sec;
  }
  const last = beats[beats.length - 1]!;
  return { beat: last, local: 1, index: beats.length - 1 };
}

export const RECIPES = [
  { n: 1 as const, title: "Animatsiyali xaritalar", detail: "Rang, front, strelka, pin, shartnoma, foiz" },
  { n: 2 as const, title: "2.5D kesilgan portretlar", detail: "Qorong‘i fondan chiqish, RGB soya" },
  { n: 3 as const, title: "Polaroid arxiv kartalar", detail: "Oq ramka, sariq yozuv, qon sachrashi" },
  { n: 4 as const, title: "Eski kino + Ken Burns", detail: "Sekin zoom, don, vignette, sana" },
  { n: 5 as const, title: "Bob kartalari va flash", detail: "Serif sarlavha, qizil ink-flash" },
];
