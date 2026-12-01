#!/usr/bin/env node
/**
 * NurAuto litsenziya kaliti generatori (sotuvchi uchun).
 *
 * Ishlatish:
 *   node scripts/gen-license.mjs PRO 2812          -> 1 kalit
 *   node scripts/gen-license.mjs PRO 2812 10       -> 10 kalit
 *   node scripts/gen-license.mjs --demo            -> demo kalitlar (har tarif uchun)
 *
 * Tariflar: START (matn/LLM), PRO (+Flow, +Veo), STUDIO (+NurVoice)
 * Muddat  : YYMM (2812 = 2028 yil dekabr)
 */

import { createHash } from 'node:crypto';

const SALT = 'NURAUTO-2026-KEY-V1';
const PLANS = ['START', 'PRO', 'STUDIO'];

function fnv(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function signature(payload) {
  const a = fnv(`${payload}#${SALT}`, 0x811c9dc5);
  const b = fnv(`${SALT}#${payload}#k`, 0x9e3779b9);
  const up = (a.toString(36) + b.toString(36)).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (up + 'ZZZZZZZZ').slice(0, 8);
}

function build(plan, exp) {
  const sig = signature(`NURAUTO-${plan}-${exp}`);
  return `NURAUTO-${plan}-${exp}-${sig.slice(0, 4)}-${sig.slice(4, 8)}`;
}

const args = process.argv.slice(2);

if (args[0] === '--demo') {
  const yy = ((new Date().getFullYear() + 2) % 100).toString().padStart(2, '0');
  const mm = String(new Date().getMonth() + 1).padStart(2, '0');
  console.log(`\nDemo kalitlar (muddat: 20${yy}.${mm}):\n`);
  for (const p of PLANS) console.log(`  ${p.padEnd(6)} ${build(p, yy + mm)}`);
  const past = new Date();
  past.setMonth(past.getMonth() - 2);
  const pastExp = `${String(past.getFullYear() % 100).padStart(2, '0')}${String(past.getMonth() + 1).padStart(2, '0')}`;
  console.log(`  MUDDATI TUGAGAN ${build('PRO', pastExp)}\n`);
  process.exit(0);
}

const plan = (args[0] || 'PRO').toUpperCase();
let exp = (args[1] || '').replace(/[^0-9]/g, '').slice(0, 4);
const count = Math.max(1, Number(args[2] || 1));

if (!PLANS.includes(plan)) {
  console.error(`Xato: tarif ${PLANS.join('/')} bo'lishi kerak`);
  process.exit(1);
}
if (exp.length !== 4) {
  exp = `${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}12`;
  console.error(`Ogohlantirish: muddat berilmadi, ${exp} ishlatiladi`);
}

for (let i = 0; i < count; i++) {
  const key = build(plan, exp);
  // checksum izoh sifatida (baza uchun)
  console.log(`${key}  # ${plan} ${createHash('sha1').update(key).digest('hex').slice(0, 8)}`);
}
