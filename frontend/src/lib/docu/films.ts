import type { Beat } from "@/lib/docu/beats";

export type MapTheme = {
  /** Modern reference geography, never inferred historical borders or factions. */
  locatorOnly?: boolean;
  historicalLayers?: import('./historical-maps').HistoricalLayer[];
  locations?: { id: string; label: string; lon: number; lat: number }[];
  /** Ordered geographic locations for illustrative trade/travel routes only. */
  route?: boolean;
  ochre: string[];
  terra: string[];
  blood: string[];
  flags: { id: string; code: string }[];
  lineA: [number, number][];
  lineB: [number, number][];
  front: [number, number][];
  pin: [number, number];
  markA: [number, number];
  markB: [number, number];
  labelA: [number, number];
  labelB: [number, number];
  lineALabel: string;
  lineBLabel: string;
  pinLabel: string;
  lossA: string;
  lossB: string;
  treatyKicker: string;
  treatyTitle: string;
  treatyLine: string;
  /** West, south, east, north. Omitted maps stay on Europe. */
  focus?: [number, number, number, number];
};

export type Film = {
  id: string;
  title: string;
  niche: string;
  minutes: number;
  chapter: string;
  chapterSub: string;
  ending: string;
  endingSub: string;
  polaroid: string;
  polaroidDate: string;
  archiveDate: string;
  cardTitle: string;
  cardDate: string;
  portraits: string[];
  polaroidSrc?: string;
  archiveSrc?: string;
  cardSrc?: string;
  theme: MapTheme;
};

const CUTS = ["/docu/cut-p1.png", "/docu/cut-p3.png", "/docu/cut-p2.png", "/docu/cut-p5.png", "/docu/cut-p4.png"];

function spin(n: number) {
  return CUTS.slice(n).concat(CUTS.slice(0, n));
}

export const FILMS: Film[] = [
  {
    id: "alliances",
    title: "The Alliances",
    niche: "To‘liq tarix",
    minutes: 18,
    chapter: "Chapter 1",
    chapterSub: "The Alliances",
    ending: "November 11th, 1918",
    endingSub: "The Armistice",
    polaroid: "Sarajevo, 1914",
    polaroidDate: "June 28, 1914",
    archiveDate: "July 23, 1914",
    cardTitle: "HMS Dreadnought",
    cardDate: "1906",
    portraits: spin(0),
    theme: {
      ochre: ["276", "040", "380", "348", "792"],
      terra: ["250", "826", "643", "056", "688", "804", "372"],
      blood: ["616", "642", "100", "191", "070", "008", "807", "499", "703"],
      flags: [
        { id: "276", code: "DE" },
        { id: "250", code: "FR" },
        { id: "826", code: "UK" },
        { id: "040", code: "AT" },
        { id: "643", code: "RU" },
      ],
      lineA: [
        [6.2, 51.2],
        [4.9, 51.0],
        [4.0, 50.6],
        [3.1, 50.1],
        [2.6, 49.2],
        [2.9, 48.7],
      ],
      lineB: [
        [5.9, 49.2],
        [7.0, 49.0],
        [7.8, 48.6],
        [8.2, 48.1],
      ],
      front: [
        [2.6, 51.05],
        [3.4, 50.5],
        [4.4, 49.9],
        [5.6, 49.25],
        [6.8, 48.9],
        [7.6, 48.2],
        [7.2, 47.6],
      ],
      pin: [18.41, 43.85],
      markA: [13.4, 52.52],
      markB: [2.35, 48.86],
      labelA: [3.2, 51.6],
      labelB: [7.2, 49.6],
      lineALabel: "Schlieffen Plan",
      lineBLabel: "Plan XVII",
      pinLabel: "June 28, 1914",
      lossA: "13% Territory",
      lossB: "10% Population",
      treatyKicker: "TREATY",
      treatyTitle: "Triple Alliance",
      treatyLine: "Germany · Austria-Hungary · Italy",
    },
  },
  {
    id: "schism",
    title: "The Great Schism",
    niche: "Cherkov tarixi",
    minutes: 22,
    chapter: "Chapter 1",
    chapterSub: "Rome and Constantinople",
    ending: "July 16, 1054",
    endingSub: "Mutual Excommunication",
    polaroid: "Hagia Sophia",
    polaroidDate: "1054",
    archiveDate: "The East, 1054",
    cardTitle: "The Patriarch",
    cardDate: "Constantinople",
    portraits: spin(1),
    theme: {
      ochre: ["380", "250", "724", "276", "040"],
      terra: ["300", "792", "643", "100", "804"],
      blood: ["191", "070", "688", "008", "807"],
      flags: [
        { id: "380", code: "VA" },
        { id: "300", code: "BY" },
        { id: "792", code: "OT" },
      ],
      lineA: [
        [12.5, 41.9],
        [16.5, 42.4],
        [20.2, 42.2],
        [24.0, 41.6],
        [29.0, 41.0],
      ],
      lineB: [
        [23.7, 37.9],
        [25.5, 39.6],
        [28.2, 40.6],
      ],
      front: [
        [14.2, 45.2],
        [16.8, 43.6],
        [19.4, 42.6],
        [22.5, 42.0],
        [26.0, 41.4],
        [29.0, 41.0],
      ],
      pin: [12.5, 41.9],
      markA: [12.5, 41.9],
      markB: [28.98, 41.01],
      labelA: [15.5, 44.2],
      labelB: [24.5, 38.6],
      lineALabel: "The West",
      lineBLabel: "The East",
      pinLabel: "Rome, 1054",
      lossA: "One Church",
      lossB: "Two Communions",
      treatyKicker: "BULL",
      treatyTitle: "The Great Schism",
      treatyLine: "Rome · Constantinople",
    },
  },
  {
    id: "reformation",
    title: "The Reformation",
    niche: "Cherkov tarixi",
    minutes: 16,
    chapter: "Chapter 2",
    chapterSub: "Wittenberg",
    ending: "1555",
    endingSub: "The Peace of Augsburg",
    polaroid: "The Church Door",
    polaroidDate: "October 31, 1517",
    archiveDate: "Wittenberg",
    cardTitle: "The Printing Press",
    cardDate: "1517",
    portraits: spin(2),
    theme: {
      ochre: ["276", "826", "528", "752", "208", "578"],
      terra: ["250", "724", "380", "040", "620", "616"],
      blood: ["056", "203", "703", "348"],
      flags: [
        { id: "276", code: "DE" },
        { id: "826", code: "UK" },
        { id: "250", code: "FR" },
        { id: "380", code: "VA" },
      ],
      lineA: [
        [12.6, 51.9],
        [11.1, 51.2],
        [10.0, 50.0],
        [8.7, 49.4],
      ],
      lineB: [
        [12.6, 51.9],
        [13.7, 51.1],
        [14.4, 50.1],
        [16.4, 48.2],
      ],
      front: [
        [6.1, 51.2],
        [8.2, 51.4],
        [10.4, 51.6],
        [12.6, 51.9],
        [14.2, 51.3],
        [16.9, 51.0],
      ],
      pin: [12.64, 51.87],
      markA: [13.4, 52.52],
      markB: [2.35, 48.86],
      labelA: [8.4, 50.2],
      labelB: [15.2, 49.2],
      lineALabel: "North",
      lineBLabel: "South",
      pinLabel: "October 31, 1517",
      lossA: "Cuius regio",
      lossB: "Eius religio",
      treatyKicker: "THESES",
      treatyTitle: "Ninety-Five Theses",
      treatyLine: "Wittenberg · 1517",
    },
  },
  {
    id: "city",
    title: "The City Falls",
    niche: "To‘liq tarix",
    minutes: 14,
    chapter: "Chapter 3",
    chapterSub: "The Last Siege",
    ending: "May 29, 1453",
    endingSub: "Constantinople",
    polaroid: "The Theodosian Walls",
    polaroidDate: "April 6, 1453",
    archiveDate: "The Golden Horn",
    cardTitle: "The Chain",
    cardDate: "1453",
    portraits: spin(3),
    theme: {
      ochre: ["792", "100", "642"],
      terra: ["300", "380", "348", "191"],
      blood: ["688", "070", "008", "807"],
      flags: [
        { id: "792", code: "OT" },
        { id: "300", code: "BY" },
        { id: "380", code: "VA" },
      ],
      lineA: [
        [26.2, 41.6],
        [27.4, 41.4],
        [28.4, 41.15],
        [28.98, 41.01],
      ],
      lineB: [
        [29.6, 41.4],
        [29.2, 41.2],
        [28.98, 41.01],
      ],
      front: [
        [28.4, 41.25],
        [28.7, 41.12],
        [29.0, 41.02],
        [29.1, 40.95],
      ],
      pin: [28.98, 41.01],
      markA: [28.98, 41.01],
      markB: [32.85, 39.93],
      labelA: [26.4, 42.2],
      labelB: [30.4, 40.4],
      lineALabel: "Land walls",
      lineBLabel: "The Horn",
      pinLabel: "May 29, 1453",
      lossA: "53 days",
      lossB: "The City",
      treatyKicker: "SIEGE",
      treatyTitle: "Constantinople",
      treatyLine: "April 6 – May 29, 1453",
    },
  },
];

export function filmBeats(film: Film): Beat[] {
  return [
    { id: "flash", kind: "flash", sec: 0.9, recipe: 5, caption: "Ink flash" },
    { id: "polaroid", kind: "polaroid", sec: 7.2, recipe: 3, caption: "Arxiv karta" },
    { id: "cutouts", kind: "cutouts", sec: 8, recipe: 2, caption: "2.5D kesim" },
    {
      id: "chapter",
      kind: "chapter",
      sec: 4.4,
      recipe: 5,
      title: film.chapter,
      sub: film.chapterSub,
      caption: "Bob sarlavhasi",
    },
    { id: "fill", kind: "map", sec: 8.5, recipe: 1, phase: "fill", caption: "Rang bo‘yash" },
    { id: "scroll", kind: "map", sec: 5.2, recipe: 1, phase: "scroll", caption: "Shartnoma" },
    { id: "arrows", kind: "map", sec: 6.4, recipe: 1, phase: "arrows", caption: "Hujum strelkalari" },
    { id: "front", kind: "map", sec: 6.2, recipe: 1, phase: "front", caption: "Front chizig‘i" },
    { id: "pin", kind: "map", sec: 5.4, recipe: 1, phase: "pin", caption: "Sana pini" },
    { id: "archive", kind: "archive", sec: 6.6, recipe: 4, caption: "Ken Burns" },
    { id: "ship", kind: "ship", sec: 5.6, recipe: 3, caption: "Polaroid kema" },
    { id: "losses", kind: "map", sec: 5.8, recipe: 1, phase: "losses", caption: "Yo‘qotish yozuvi" },
    {
      id: "end",
      kind: "chapter",
      sec: 4.6,
      recipe: 5,
      title: film.ending,
      sub: film.endingSub,
      caption: "Yakun",
    },
  ];
}

export function beatTotal(beats: Beat[]) {
  return beats.reduce((n, b) => n + b.sec, 0);
}

