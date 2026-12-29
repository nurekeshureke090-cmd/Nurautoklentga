import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, copyFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'public/history-assets');
const optional = process.argv.includes('--optional');
const mapCommit = '2bc211ee968eef5706857a171e68c199ae47c80f';
const mapSource = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/' + mapCommit;
const modelUrl = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx';
const digest = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function fetchBytes(url, limit) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + new URL(url).hostname);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > limit) throw new Error('Unexpected asset size');
  return bytes;
}
async function ensure(name, url, validate, limit) {
  const file = join(out, name);
  let bytes;
  try { bytes = await readFile(file); } catch {}
  if (bytes && validate(bytes)) return;
  bytes = await fetchBytes(url, limit);
  if (!validate(bytes)) throw new Error('Asset validation failed: ' + name);
  await writeFile(file + '.tmp', bytes);
  await rename(file + '.tmp', file);
}
async function run() {
  await mkdir(join(out, 'ort'), { recursive: true });
  await mkdir(join(out, 'maps'), { recursive: true });
  let failures = 0;
  async function attempt(label, action) {
    try { await action(); console.log('History assets:', label, 'ready'); }
    catch (err) { failures++; console.warn('History assets:', label, String(err)); }
  }
  await Promise.all([
    attempt('U2NetP model', async () => {
      await ensure('u2netp.onnx', modelUrl, bytes => bytes.length === 4574861 && sha(bytes) === digest, 5_000_000);
      for (const file of ['ort-wasm.wasm', 'ort-wasm-simd.wasm']) await copyFile(join(root, 'node_modules/onnxruntime-web/dist', file), join(out, 'ort', file));
    }),
    attempt('historical map data and license', async () => {
      await ensure('maps/LICENSE', mapSource + '/LICENSE', b => b.includes('GNU GENERAL PUBLIC LICENSE'), 100_000);
      for (const year of [1914, 1920, 1938, 1945]) {
        await ensure('maps/world_' + year + '.geojson', mapSource + '/geojson/world_' + year + '.geojson', b => {
          try { const x = JSON.parse(b.toString('utf8')); return x.type === 'FeatureCollection' && x.features.length > 0; } catch { return false; }
        }, 5_000_000);
      }
    }),
  ]);
  await writeFile(join(out, 'NOTICE.txt'), `U2NetP: original project https://github.com/xuebinqin/U-2-Net (Apache-2.0); ONNX artifact from ${modelUrl}; SHA256 ${digest}. Rembg project MIT. See upstream for model terms. ONNX Runtime MIT. Historical maps: André Ourednik & contributors, GPL-3.0, unmodified sources ${mapSource}/geojson/; full data license maps/LICENSE. Historical boundaries are approximate and disputed. Other years fetched separately from the same immutable commit.\n`);
  if (failures && !optional) process.exitCode = 1;
}
run().catch(err => { console.warn(err); if (!optional) process.exitCode = 1; });
