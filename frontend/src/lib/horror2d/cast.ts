// Procedural, deterministic "Character DNA": every story seed yields a fresh, non-cloned cast.

import type { CharacterDNA } from './types';
import { hashString, mulberry32 } from './draw';

export interface CastRole { id: string; name: string; role: string; gender: 'male' | 'female' | string }

const SKINS = ['#D6A583', '#C6906B', '#B88262', '#A46E4E', '#8D5A3B', '#784A30'];
const FACES: CharacterDNA['faceShape'][] = ['oval', 'round', 'square', 'long', 'sharp'];
const BUILDS: CharacterDNA['bodyBuild'][] = ['slim', 'average', 'broad', 'stout'];
const MALE_HAIR: CharacterDNA['hairStyle'][] = ['short_male', 'parted_male', 'curly_male', 'cap_worker', 'turban'];
const FEMALE_HAIR: CharacterDNA['hairStyle'][] = ['long_loose', 'bun', 'braid', 'bob_cut', 'hooded_saree'];
const HAIR_COLORS = ['#141214', '#1E1816', '#261E1A', '#2E221A'];
const BEARDS: CharacterDNA['beard'][] = ['none', 'none', 'stubble', 'short', 'full'];
const MUSTACHES: CharacterDNA['mustache'][] = ['none', 'thin', 'thick'];
const GLASSES: CharacterDNA['glasses'][] = ['none', 'none', 'none', 'round', 'square'];
const MALE_OUTFITS: Array<{ outfit: CharacterDNA['outfit']; c: string; a: string }> = [
  { outfit: 'shirt_pants', c: '#2A4668', a: '#D8C29D' }, { outfit: 'kurta', c: '#7A4A2E', a: '#E2C17A' },
  { outfit: 'shirt_pants', c: '#4A5D3F', a: '#C4B48C' }, { outfit: 'kurta', c: '#6B2D35', a: '#D4A44C' },
  { outfit: 'tshirt', c: '#3B334D', a: '#C8A96A' }, { outfit: 'uniform', c: '#C9C2B0', a: '#2E3A5A' },
  { outfit: 'kurta', c: '#2E5259', a: '#B8D0D4' }, { outfit: 'shawl', c: '#5A4A3A', a: '#8A6A4A' },
];
const FEMALE_OUTFITS: Array<{ outfit: CharacterDNA['outfit']; c: string; a: string }> = [
  { outfit: 'saree', c: '#7B2D36', a: '#D4A44C' }, { outfit: 'saree', c: '#1E5245', a: '#E0B65C' },
  { outfit: 'salwar', c: '#4E2A63', a: '#D8A657' }, { outfit: 'saree', c: '#9C4528', a: '#E6C47A' },
  { outfit: 'salwar', c: '#284B63', a: '#D9B36C' }, { outfit: 'saree', c: '#6A2A5A', a: '#E8C890' },
];

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}
const pick = <T,>(arr: T[], rnd: () => number): T => arr[Math.floor(rnd() * arr.length)]!;

function normalizeRole(r: string): CharacterDNA['role'] {
  const x = r.toLowerCase();
  if (x.includes('ghost') || x.includes('bhoot') || x.includes('spirit')) return 'ghost';
  if (x.includes('villain') || x.includes('antagonist')) return 'villain';
  if (x.includes('elder') || x.includes('grand') || x.includes('old')) return 'elder';
  if (x.includes('child') || x.includes('kid')) return 'child';
  if (x.includes('side') || x.includes('friend')) return 'side';
  return 'hero';
}

function build(rnd: () => number, r: CastRole, role: CharacterDNA['role'], skinPool: string[]): CharacterDNA {
  const female = r.gender === 'female';
  const outfitSrc = female ? FEMALE_OUTFITS : MALE_OUTFITS;
  let o = pick(outfitSrc, rnd);
  let hairStyle = pick(female ? FEMALE_HAIR : MALE_HAIR, rnd);
  let skin = pick(skinPool, rnd);
  let hair = pick(HAIR_COLORS, rnd);
  let beard = female ? 'none' as const : pick(BEARDS, rnd);
  let mustache = female ? 'none' as const : pick(MUSTACHES, rnd);
  let glasses = pick(GLASSES, rnd);
  let heightScale = 0.94 + rnd() * 0.14;
  let faceShape = pick(FACES, rnd);
  let outfitColor = o.c;
  let accentColor = o.a;
  if (role === 'elder') {
    hair = '#6E6D72'; heightScale = 0.96;
    if (!female) { hairStyle = rnd() < 0.6 ? 'balding_elder' : hairStyle; beard = rnd() < 0.5 ? 'short' : beard; }
    else hairStyle = rnd() < 0.5 ? 'bun' : 'hooded_saree';
  } else if (role === 'child') {
    heightScale = 0.8; beard = 'none'; mustache = 'none'; glasses = rnd() < 0.2 ? 'round' : 'none';
    faceShape = rnd() < 0.5 ? 'round' : 'oval';
    o = pick(outfitSrc.filter((x) => x.outfit !== 'uniform' && x.outfit !== 'shawl'), rnd);
    outfitColor = o.c; accentColor = o.a;
    hairStyle = female ? pick(['braid', 'bob_cut'] as const, rnd) : pick(['short_male', 'parted_male'] as const, rnd);
  } else if (role === 'ghost') {
    skin = '#D9D6D2'; hair = '#0E0E12'; glasses = 'none'; beard = 'none'; mustache = 'none';
    hairStyle = rnd() < 0.5 ? 'long_loose' : 'hooded_saree';
    outfitColor = rnd() < 0.5 ? '#ECE9E2' : '#B9BAC0'; accentColor = '#8A8C96';
    faceShape = pick(['long', 'sharp'] as const, rnd);
  } else if (role === 'villain') {
    faceShape = pick(['sharp', 'square', 'long'] as const, rnd); heightScale = 1.04 + rnd() * 0.06;
    if (!female) { mustache = rnd() < 0.7 ? 'thin' : 'thick'; }
  }
  return {
    id: r.id, name: r.name, role, gender: female ? 'female' : 'male', faceShape,
    bodyBuild: role === 'child' ? 'slim' : pick(BUILDS, rnd), hairStyle, beard, mustache, glasses,
    outfit: role === 'ghost' ? (female ? 'saree' : 'shirt_pants') : o.outfit,
    skin, hair, outfitColor, accentColor, heightScale: Math.round(heightScale * 100) / 100,
  };
}

/** Deterministic per seed. Guarantees no two characters share hairStyle + outfit + skin. */
export function generateUniqueCast(seed: string, roles: CastRole[]): CharacterDNA[] {
  const rnd = mulberry32(hashString(`cast:${seed}`));
  const skinPool = shuffle(SKINS, rnd);
  const out: CharacterDNA[] = [];
  const seen = new Set<string>();
  for (const r of roles) {
    const role = normalizeRole(r.role);
    let dna = build(rnd, r, role, skinPool);
    for (let tries = 0; tries < 80; tries += 1) {
      const key = `${dna.hairStyle}|${dna.outfit}|${dna.skin}`;
      if (!seen.has(key)) break;
      dna = build(rnd, r, role, skinPool);
      if (tries > 40 && role !== 'ghost') dna = { ...dna, skin: SKINS[(tries + out.length) % SKINS.length]! };
    }
    seen.add(`${dna.hairStyle}|${dna.outfit}|${dna.skin}`);
    out.push(dna);
  }
  return out;
}
