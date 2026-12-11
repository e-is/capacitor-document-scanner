#!/usr/bin/env node
/**
 * Recompute the expected `warp` size of every fixture with corners in test/fixtures/ground-truth.json
 * (docs/algorithm.md 2.1–2.3, default maxSize), keeping its `paperFormat` (default 'auto'), and reformat the file.
 * Run it after adding or editing the corners of a real photo.
 *
 * Usage: node scripts/fixtures/update-warp.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GT_FILE = path.join(ROOT, 'test/fixtures/ground-truth.json');

function warpSize(c, paperFormat = 'auto', maxSize = 3508) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let w = Math.max(dist(c[1], c[0]), dist(c[2], c[3]));
  let h = Math.max(dist(c[3], c[0]), dist(c[2], c[1]));
  if (paperFormat === 'A4') {
    const l = Math.max(w, h);
    if (h >= w) [w, h] = [l / Math.SQRT2, l];
    else [w, h] = [l, l / Math.SQRT2];
  }
  const long = Math.max(w, h);
  if (long > maxSize) {
    w *= maxSize / long;
    h *= maxSize / long;
  }
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
}

const gt = JSON.parse(fs.readFileSync(GT_FILE, 'utf8'));
for (const entry of Object.values(gt)) {
  if (!entry.corners) continue;
  const paperFormat = entry.warp?.paperFormat ?? 'auto';
  entry.warp = { paperFormat, ...warpSize(entry.corners, paperFormat) };
}
const sorted = Object.fromEntries(Object.keys(gt).sort().map((k) => [k, gt[k]]));
const json = JSON.stringify(sorted, null, 2)
  .replace(/\[\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\]/g, '[$1, $2]')
  .replace(/\[\s*(\[[^\]]*\]),\s*(\[[^\]]*\]),\s*(\[[^\]]*\]),\s*(\[[^\]]*\])\s*\]/g, '[$1, $2, $3, $4]');
fs.writeFileSync(GT_FILE, json + '\n');
console.log(`${Object.keys(sorted).length} fixtures`);
