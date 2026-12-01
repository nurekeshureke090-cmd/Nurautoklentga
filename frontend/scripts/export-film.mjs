#!/usr/bin/env node
/**
 * huashu-motion film → MP4 eksport skripti (Node/CLI).
 *
 * Brauzersiz kompyuterlarda (CI, server) ham ishlaydi:
 * huashu-motion'ning o'z `om render` yo'lini ishlatadi (Chrome + FFmpeg):
 *
 *   npm run export:film -- --in film.html --out film.mp4 [--fps 30]
 *
 * Bu skript ikki rejimni qo'llab-quvvatlaydi:
 *   1) `om render` mavjud bo'lsa (github.com/alchaincyf/huashu-motion → `npx om render`),
 *      uni chaqiradi.
 *   2) Aks holda aniq ko'rsatma beradi (brauzer ichidagi render — montaj → huashu-motion → «yig'ish»).
 *
 * Eslatma: bu repo backend'ga yangi og'ir bog'liqlik qo'shmaydi.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const get = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const input = get('--in', 'film.html');
const output = get('--out', 'film.mp4');
const fps = get('--fps', '30');

if (!existsSync(input)) {
  console.error(`✖ Film topilmadi: ${input}`);
  console.error('  Montaj → huashu-motion → «Film HTML» tugmasi bilan yuklab oling.');
  process.exit(1);
}

const inPath = resolve(input);
const outPath = resolve(output);

console.log(`huashu-motion → ${outPath} (${fps} fps)`);
console.log(`  manba: ${inPath}`);

// `om` CLI mavjudligini tekshiramiz (huashu-motion skill orqali o'rnatiladi)
const probe = spawn('npx', ['--yes', 'om', '--version'], { stdio: 'ignore' });

probe.on('error', () => () => {});
probe.on('exit', (code) => {
  if (code !== 0) {
    console.error('\n✖ `om` (huashu-motion CLI) topilmadi.');
    console.error('  O‘rnatish: npx skills add alchaincyf/huashu-motion   (yoki: npm i -g @huashu/motion)');
    console.error('  Keyin:     om render ' + inPath + ' --out ' + outPath + ' --fps ' + fps);
    console.error('\n  Brauzersiz kerak bo‘lmasa — ilova ichida: Montaj → huashu-motion → «huashu bilan yig‘ish»');
    process.exit(2);
  }

  const run = spawn('npx', ['--yes', 'om', 'render', inPath, '--out', outPath, '--fps', fps], {
    stdio: 'inherit',
  });
  run.on('exit', (c) => process.exit(c ?? 0));
});
