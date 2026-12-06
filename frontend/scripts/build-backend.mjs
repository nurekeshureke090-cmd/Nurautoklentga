#!/usr/bin/env node
/**
 * Backend (Express) ni bitta CJS faylga yig'adi: frontend/api/_backend.cjs
 *
 * Nega kerak: Vercel serverless funksiyalar TypeScript manbani import qila olmaydi va
 * Vercel `frontend` papkasidan tashqaridagi node_modules ni ko'rmaydi.
 * Shuning uchun butun backend (barcha dependency'lari bilan) bundle qilinadi va
 * `api/[...path].ts` faqat shu faylni talab qiladi.
 */
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url));
const feRoot = path.resolve(here, "..");
const beRoot = path.resolve(feRoot, "..", "backend");
const entry = path.join(beRoot, "src", "app.ts");
const outfile = path.join(feRoot, "_backend", "bundle.cjs");

if (!fs.existsSync(entry)) {
  console.warn(`[build-backend] backend topilmadi (${entry}) — o'tkazib yuborildi`);
  process.exit(0);
}

// Vercel only installs frontend dependencies. Its cached backend node_modules may
// contain express yet miss dependencies newly added to backend/package-lock.json.
// Always use a clean lockfile install on Vercel; preserve local dev dependencies.
// Native optional modules such as better-sqlite3 are intentionally omitted there.
const beModules = path.join(beRoot, "node_modules", "express");
const isVercel = Boolean(process.env.VERCEL);
if (isVercel || !fs.existsSync(beModules)) {
  console.log("[build-backend] backend dependency'lari o'rnatilmoqda…");
  execFileSync(
    "npm",
    [isVercel ? "ci" : "install", "--omit=dev", "--omit=optional", "--no-audit", "--no-fund"],
    { cwd: beRoot, stdio: "inherit", shell: process.platform === "win32" },
  );
}

// Native / og'ir modullar bundle qilinmaydi. Ular optional: yo'q bo'lsa backend
// o'zi "database yo'q" rejimida ishlaydi (getDatabaseSafe).
const external = [
  "better-sqlite3",
  "sqlite3",
  "pg",
  "pg-native",
  "mysql2",
  "bcrypt",
  "canvas",
  "sharp",
  "ffmpeg-static",
  "puppeteer",
  "bufferutil",
  "utf-8-validate",
  // DIQQAT: `ws` bu ro'yxatda BO'LMASLIGI kerak. `isomorphic-ws` (edge-tts orqali)
  // `require('ws')` qiladi; `ws` external bo'lsa bundle uni runtime'da qidiradi va
  // Vercel'da topilmay "Cannot find module 'ws'" bilan butun API yiqiladi.
  // `ws` — sof JS (native emas), shuning uchun uni bundle ICHIGA qo'shamiz.
];

await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  sourcemap: false,
  minify: false,
  logLevel: "info",
  external,
  banner: {
    js: `/* NurAuto backend bundle — avtomatik yaratilgan, qo'lda tahrirlanmaydi. */`,
  },
  define: { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV || "production") },
});

// Webpack/turbopack annotatsiya izlarini tozalaymiz: esbuild `0 && (module.exports = {...})`
// shaklidagi "tree-shaking" qatorini qoldiradi, Next buni o'z moduli deb o'ylab, eksportlarni
// yo'qotadi. Qator o'chiriladi (u hech qachon bajarilmaydi, faqat bundle tahlili uchun).
{
  const src = fs.readFileSync(outfile, "utf8").replace(/^0 && \(module\.exports = \{[\s\S]*?\n\}\);\s*$/m, "");
  fs.writeFileSync(outfile, src);
}

const kb = (fs.statSync(outfile).size / 1024).toFixed(0);
console.log(`[build-backend] tayyor: _backend/bundle.cjs (${kb} KB)`);
