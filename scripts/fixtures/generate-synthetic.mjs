#!/usr/bin/env node
/**
 * Deterministic generator of the synthetic test fixtures (test/fixtures/images/synthetic-*.jpg) and of their exact
 * ground truth (merged into test/fixtures/ground-truth.json, real photo entries are kept).
 *
 * A form-like A4 page (printed table, handwriting-like strokes in blue, red and pencil grey, a yellow highlight,
 * check boxes) is warped with a perspective onto a background (dark wood, light table, cluttered desk), with uneven
 * lighting and a soft shadow. Variants: blurred, glare, too small, no page.
 *
 * Uses the FULL OpenCV.js build of @techstark/opencv-js (drawing functions, not in the reduced wasm/opencv.js)
 * and jpeg-js (deterministic JPEG encoder). Same seed => same bytes.
 *
 * Usage: node scripts/fixtures/generate-synthetic.mjs [--only <name>]
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = path.join(ROOT, 'test/fixtures/images');
const GT_FILE = path.join(ROOT, 'test/fixtures/ground-truth.json');
const JPEG_QUALITY = 90;

// Page size in "page space" (A4 portrait, 150 dpi)
const PAGE_W = 1240;
const PAGE_H = 1754;

/** Deterministic PRNG (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}

function loadOpenCV() {
  const cv = require('@techstark/opencv-js');
  // Never `await cv` nor resolve a promise with it: the module is a thenable resolving to itself (infinite loop).
  return new Promise((resolve) => {
    if (typeof cv.Mat === 'function') resolve({ cv });
    else cv.onRuntimeInitialized = () => resolve({ cv });
  });
}

// Colors are BGR(A)
const INK_BLACK = [35, 30, 30, 255];
const INK_BLUE = [150, 60, 25, 255];
const INK_RED = [40, 35, 190, 255];
const PENCIL = [110, 105, 100, 255];

/** A handwriting-like stroke: a smooth wavy polyline with loops, from (x, y) over `len` px. */
function handwriting(cv, img, r, x, y, len, height, color, thickness) {
  const pts = [];
  const steps = Math.max(8, Math.round(len / 3));
  const f1 = r.range(0.08, 0.16);
  const f2 = r.range(0.02, 0.05);
  const phase = r.range(0, Math.PI * 2);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * len;
    const px = x + t + Math.sin(t * f1 + phase) * height * 0.35;
    const py = y - Math.abs(Math.sin(t * f1 * 0.5 + phase)) * height * 0.8 + Math.sin(t * f2) * height * 0.2;
    pts.push(Math.round(px), Math.round(py));
  }
  const mat = cv.matFromArray(pts.length / 2, 1, cv.CV_32SC2, pts);
  const vec = new cv.MatVector();
  vec.push_back(mat);
  cv.polylines(img, vec, false, new cv.Scalar(...color), thickness, cv.LINE_AA);
  vec.delete();
  mat.delete();
}

/** Render the flat page (BGR, PAGE_W × PAGE_H). Blank margin: 5 % of each side. */
function renderPage(cv, r) {
  const paper = [r.int(228, 236), r.int(234, 240), r.int(236, 243), 255];
  const page = new cv.Mat(PAGE_H, PAGE_W, cv.CV_8UC3, new cv.Scalar(...paper));
  const mx = Math.round(PAGE_W * 0.07);
  const my = Math.round(PAGE_H * 0.06);
  const black = new cv.Scalar(...INK_BLACK);
  // Title and header lines
  cv.putText(page, 'FICHE DE RELEVE - OBSERVATION', new cv.Point(mx, my + 40), cv.FONT_HERSHEY_DUPLEX, 1.4, black, 2, cv.LINE_AA);
  cv.putText(page, 'Navire : ............  Date : ....../....../......', new cv.Point(mx, my + 95), cv.FONT_HERSHEY_SIMPLEX, 0.9, black, 2, cv.LINE_AA);
  handwriting(cv, page, r, mx + 150, my + 88, 220, 22, INK_BLUE, 3);
  handwriting(cv, page, r, mx + 560, my + 88, 200, 22, INK_BLUE, 3);
  // Table
  const top = my + 140;
  const rows = 18;
  const rowH = 62;
  const colX = [mx, mx + 90, mx + 420, mx + 620, mx + 820, PAGE_W - mx];
  const bottom = top + rows * rowH;
  // header shading
  cv.rectangle(page, new cv.Point(colX[0], top), new cv.Point(colX[5], top + rowH), new cv.Scalar(200, 200, 200, 255), -1);
  const headers = ['N', 'Espece', 'Taille', 'Poids', 'Remarques'];
  for (let c = 0; c < 5; c++) {
    cv.putText(page, headers[c], new cv.Point(colX[c] + 10, top + 42), cv.FONT_HERSHEY_SIMPLEX, 0.9, black, 2, cv.LINE_AA);
  }
  for (let i = 0; i <= rows; i++) {
    cv.line(page, new cv.Point(colX[0], top + i * rowH), new cv.Point(colX[5], top + i * rowH), black, i === 0 || i === rows ? 3 : 2, cv.LINE_8);
  }
  for (const x of colX) cv.line(page, new cv.Point(x, top), new cv.Point(x, bottom), black, 2, cv.LINE_8);
  // Yellow highlight over a row (multiply blend)
  const hlRow = r.int(3, rows - 3);
  const hl = page.roi(new cv.Rect(colX[1] + 4, top + hlRow * rowH + 8, colX[3] - colX[1] - 8, rowH - 16));
  const yellow = new cv.Mat(hl.rows, hl.cols, hl.type(), new cv.Scalar(90, 240, 255, 255));
  cv.multiply(hl, yellow, hl, 1 / 255);
  yellow.delete();
  hl.delete();
  // Row content
  for (let i = 1; i < rows; i++) {
    const y = top + i * rowH + rowH - 18;
    cv.putText(page, String(i), new cv.Point(colX[0] + 20, y), cv.FONT_HERSHEY_SIMPLEX, 0.8, black, 2, cv.LINE_AA);
    if (i < rows - 4) {
      const ink = r.next() < 0.8 ? INK_BLUE : INK_RED;
      handwriting(cv, page, r, colX[1] + 15, y, r.range(120, 280), 26, ink, 3);
      handwriting(cv, page, r, colX[2] + 15, y, r.range(60, 140), 24, ink, 3);
      handwriting(cv, page, r, colX[3] + 15, y, r.range(60, 140), 24, PENCIL, 2);
      if (r.next() < 0.3) handwriting(cv, page, r, colX[4] + 15, y, r.range(60, 160), 22, INK_RED, 2);
    }
  }
  // Check boxes, some ticked (pencil) or crossed (blue)
  const boxY = bottom + 50;
  const labels = ['Rejet', 'Vivant', 'Mort', 'Echantillon'];
  for (let i = 0; i < labels.length; i++) {
    const x = mx + i * 260;
    cv.rectangle(page, new cv.Point(x, boxY), new cv.Point(x + 28, boxY + 28), black, 2, cv.LINE_8);
    cv.putText(page, labels[i], new cv.Point(x + 40, boxY + 24), cv.FONT_HERSHEY_SIMPLEX, 0.8, black, 2, cv.LINE_AA);
    if (i % 2 === 0) {
      cv.line(page, new cv.Point(x + 5, boxY + 15), new cv.Point(x + 12, boxY + 24), new cv.Scalar(...PENCIL), 2, cv.LINE_AA);
      cv.line(page, new cv.Point(x + 12, boxY + 24), new cv.Point(x + 26, boxY + 2), new cv.Scalar(...PENCIL), 2, cv.LINE_AA);
    } else if (i === 1) {
      cv.line(page, new cv.Point(x + 4, boxY + 4), new cv.Point(x + 24, boxY + 24), new cv.Scalar(...INK_BLUE), 3, cv.LINE_AA);
      cv.line(page, new cv.Point(x + 24, boxY + 4), new cv.Point(x + 4, boxY + 24), new cv.Scalar(...INK_BLUE), 3, cv.LINE_AA);
    }
  }
  // Signature
  handwriting(cv, page, r, PAGE_W - mx - 330, boxY + 130, 300, 40, INK_BLUE, 3);
  cv.putText(page, 'Signature :', new cv.Point(PAGE_W - mx - 520, boxY + 120), cv.FONT_HERSHEY_SIMPLEX, 0.8, black, 2, cv.LINE_AA);
  return page;
}

/** Fill a BGR image with a background texture. */
function renderBackground(cv, r, width, height, kind) {
  const img = new cv.Mat(height, width, cv.CV_8UC3);
  const d = img.data;
  if (kind === 'wood') {
    // dark wood: brown, horizontal grain (sine + noise per row), plank joints
    const plank = r.int(180, 260);
    const phases = Array.from({ length: 64 }, () => r.range(0, Math.PI * 2));
    for (let y = 0; y < height; y++) {
      const p = Math.floor(y / plank);
      const rowNoise = Math.sin(y * 0.21 + phases[p % 64]) * 10 + Math.sin(y * 0.047 + phases[(p + 7) % 64]) * 14;
      for (let x = 0; x < width; x++) {
        const grain = Math.sin(x * 0.006 + y * 0.03 + phases[(p + 3) % 64] + Math.sin(x * 0.01) * 2) * 9;
        const joint = y % plank < 3 ? -35 : 0;
        const v = 70 + rowNoise + grain + joint + (r.next() - 0.5) * 10;
        const i = (y * width + x) * 3;
        d[i] = clamp8(v * 0.45);
        d[i + 1] = clamp8(v * 0.72);
        d[i + 2] = clamp8(v * 1.05);
      }
    }
  } else if (kind === 'light') {
    // light table (low contrast with the paper): beige/grey with faint mottling
    const fx = r.range(0.003, 0.008);
    const fy = r.range(0.003, 0.008);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const v = 172 + Math.sin(x * fx) * 6 + Math.cos(y * fy) * 6 + (r.next() - 0.5) * 8;
        const i = (y * width + x) * 3;
        d[i] = clamp8(v * 0.93);
        d[i + 1] = clamp8(v * 0.98);
        d[i + 2] = clamp8(v);
      }
    }
  } else {
    // cluttered desk: mid grey with random objects
    for (let i = 0; i < d.length; i += 3) {
      const v = 120 + (r.next() - 0.5) * 12;
      d[i] = clamp8(v);
      d[i + 1] = clamp8(v * 1.02);
      d[i + 2] = clamp8(v * 1.04);
    }
    const n = r.int(14, 22);
    for (let k = 0; k < n; k++) {
      const color = new cv.Scalar(r.int(20, 230), r.int(20, 230), r.int(20, 230), 255);
      const x = r.int(0, width);
      const y = r.int(0, height);
      const t = r.next();
      if (t < 0.4) {
        cv.rectangle(img, new cv.Point(x, y), new cv.Point(x + r.int(40, 300), y + r.int(20, 200)), color, -1, cv.LINE_AA);
      } else if (t < 0.7) {
        cv.circle(img, new cv.Point(x, y), r.int(15, 90), color, -1, cv.LINE_AA);
      } else {
        cv.line(img, new cv.Point(x, y), new cv.Point(x + r.int(-300, 300), y + r.int(-300, 300)), color, r.int(3, 14), cv.LINE_AA);
      }
    }
  }
  return img;
}

function clamp8(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** Perspective quad of the page in the image: centred, `fill` = page height / image height, jittered corners. */
function pageQuad(r, width, height, fill, jitter, landscape) {
  const ratio = landscape ? Math.SQRT2 : 1 / Math.SQRT2; // w / h of the page as seen
  let h = height * fill;
  let w = h * ratio;
  if (w > width * 0.92) {
    w = width * 0.92;
    h = w / ratio;
  }
  const cx = width / 2 + r.range(-0.05, 0.05) * width;
  const cy = height / 2 + r.range(-0.04, 0.04) * height;
  const j = () => r.range(-jitter, jitter) * Math.min(w, h);
  const q = [
    { x: cx - w / 2 + j(), y: cy - h / 2 + j() },
    { x: cx + w / 2 + j(), y: cy - h / 2 + j() },
    { x: cx + w / 2 + j(), y: cy + h / 2 + j() },
    { x: cx - w / 2 + j(), y: cy + h / 2 + j() },
  ];
  // a little perspective: top side shorter (camera tilted)
  const k = r.range(0.02, 0.08) * w;
  q[0].x += k;
  q[1].x -= k;
  return q.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}

/** Composite the warped page onto the background. `quad`: TL, TR, BR, BL of the page in the image. */
function composite(cv, bg, page, quad, landscape) {
  // page space corners (pixel centres), rotated when the page is seen landscape
  const W = page.cols - 1;
  const H = page.rows - 1;
  const src = landscape
    ? [0, H, 0, 0, W, 0, W, H] // page rotated 90° counter-clockwise: its BL is seen top-left
    : [0, 0, W, 0, W, H, 0, H];
  const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, src);
  const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flatMap((p) => [p.x, p.y]));
  const m = cv.getPerspectiveTransform(srcPts, dstPts);
  const warped = new cv.Mat();
  const mask = new cv.Mat();
  const white = new cv.Mat(page.rows, page.cols, cv.CV_8UC1, new cv.Scalar(255));
  const size = new cv.Size(bg.cols, bg.rows);
  cv.warpPerspective(page, warped, m, size, cv.INTER_AREA, cv.BORDER_CONSTANT, new cv.Scalar());
  cv.warpPerspective(white, mask, m, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
  // alpha blend (antialiased edge)
  const b = bg.data;
  const w = warped.data;
  const a = mask.data;
  for (let i = 0; i < a.length; i++) {
    const alpha = a[i] / 255;
    if (alpha === 0) continue;
    for (let c = 0; c < 3; c++) b[i * 3 + c] = Math.round(b[i * 3 + c] * (1 - alpha) + w[i * 3 + c] * alpha);
  }
  // soft drop shadow is not drawn (keeps the page edge exact)
  [srcPts, dstPts, m, warped, mask, white].forEach((x) => x.delete());
}

/** Uneven lighting (linear gradient) + a soft cast shadow (blurred polygon) + sensor noise. */
function lighting(cv, r, img, strength) {
  const width = img.cols;
  const height = img.rows;
  const shade = new cv.Mat(height, width, cv.CV_8UC1, new cv.Scalar(255));
  // shadow polygon (e.g. the phone/hand) over one side
  const side = r.int(0, 3);
  const s = r.range(0.25, 0.45);
  let poly;
  if (side === 0) poly = [0, 0, width * s, 0, width * s * 0.6, height, 0, height];
  else if (side === 1) poly = [width, 0, width * (1 - s), 0, width * (1 - s * 0.5), height, width, height];
  else if (side === 2) poly = [0, height, width, height, width, height * (1 - s), 0, height * (1 - s * 0.6)];
  else poly = [0, 0, width, 0, width, height * s * 0.6, 0, height * s];
  const pts = cv.matFromArray(4, 1, cv.CV_32SC2, poly.map(Math.round));
  const vec = new cv.MatVector();
  vec.push_back(pts);
  cv.fillPoly(shade, vec, new cv.Scalar(Math.round(255 * (1 - 0.3 * strength))));
  cv.GaussianBlur(shade, shade, new cv.Size(0, 0), Math.min(width, height) * 0.06);
  const d = img.data;
  const sh = shade.data;
  // light falls off linearly (darkening only: the paper stays below GLARE_LEVEL)
  const angle = r.range(0, Math.PI * 2);
  const gx = Math.cos(angle);
  const gy = Math.sin(angle);
  const fall = 0.25 * strength;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const t = 0.5 + 0.5 * (gx * (x / width - 0.5) * 2 + gy * (y / height - 0.5) * 2) * Math.SQRT1_2;
      const g = 1 - fall * t;
      const f = (sh[i] / 255) * g;
      for (let c = 0; c < 3; c++) d[i * 3 + c] = clamp8(d[i * 3 + c] * f + (r.next() - 0.5) * 6);
    }
  }
  pts.delete();
  vec.delete();
  shade.delete();
}

/** A glare spot: saturated white ellipse with soft edges, centred on the page. */
function glare(cv, r, img, quad) {
  const cx = (quad[0].x + quad[2].x) / 2 + r.range(-40, 40);
  const cy = (quad[0].y + quad[2].y) / 2 + r.range(-40, 40);
  const pageW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
  const spot = new cv.Mat(img.rows, img.cols, cv.CV_8UC1, new cv.Scalar(0));
  cv.ellipse(spot, new cv.Point(Math.round(cx), Math.round(cy)), new cv.Size(Math.round(pageW * 0.2), Math.round(pageW * 0.13)), r.range(0, 180), 0, 360, new cv.Scalar(255), -1, cv.LINE_AA);
  cv.GaussianBlur(spot, spot, new cv.Size(0, 0), pageW * 0.03);
  const d = img.data;
  const s = spot.data;
  for (let i = 0; i < s.length; i++) {
    // core of the spot fully saturated
    const a = Math.min(1, (s[i] / 255) * 1.6);
    if (a === 0) continue;
    for (let c = 0; c < 3; c++) d[i * 3 + c] = clamp8(d[i * 3 + c] * (1 - a) + 255 * a);
  }
  spot.delete();
}

/** docs/algorithm.md 2.1–2.3 (same formula as src/web/algorithms.ts `warpSize`). */
function warpSize(c, paperFormat = 'auto', maxSize = 3508) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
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

/** The fixtures: name → parameters. */
const FIXTURES = [
  { name: 'synthetic-wood-portrait.jpg', seed: 11, bg: 'wood', size: [1200, 1600], fill: 0.8, jitter: 0.05, light: 1, paperFormat: 'A4' },
  { name: 'synthetic-wood-landscape.jpg', seed: 12, bg: 'wood', size: [1600, 1200], fill: 0.85, jitter: 0.06, light: 0.8, landscape: true },
  { name: 'synthetic-light-table.jpg', seed: 21, bg: 'light', size: [1200, 1600], fill: 0.78, jitter: 0.06, light: 0.4 },
  { name: 'synthetic-light-table-tilted.jpg', seed: 22, bg: 'light', size: [1500, 1500], fill: 0.72, jitter: 0.1, light: 0.3 },
  { name: 'synthetic-cluttered.jpg', seed: 31, bg: 'clutter', size: [1600, 1200], fill: 0.8, jitter: 0.07, light: 1 },
  { name: 'synthetic-cluttered-shadow.jpg', seed: 32, bg: 'clutter', size: [1200, 1600], fill: 0.75, jitter: 0.08, light: 1.2, paperFormat: 'A4' },
  { name: 'synthetic-large.jpg', seed: 41, bg: 'wood', size: [2400, 3200], fill: 0.86, jitter: 0.03, light: 0.6, flags: { tooSmall: false } },
  { name: 'synthetic-blurred.jpg', seed: 51, bg: 'wood', size: [1200, 1600], fill: 0.8, jitter: 0.05, light: 0.8, blur: 3.5, flags: { blurry: true } },
  { name: 'synthetic-glare.jpg', seed: 61, bg: 'wood', size: [1200, 1600], fill: 0.8, jitter: 0.05, light: 0.6, glare: true, flags: { glare: true } },
  { name: 'synthetic-too-small.jpg', seed: 71, bg: 'wood', size: [1600, 1200], fill: 0.68, jitter: 0.03, light: 0.6, flags: { tooSmall: true } },
  { name: 'synthetic-no-page-wood.jpg', seed: 81, bg: 'wood', size: [1600, 1200], noPage: true },
  { name: 'synthetic-no-page-cluttered.jpg', seed: 82, bg: 'clutter', size: [1200, 1600], noPage: true },
];

/** JSON with 2-space indentation, points kept on one line: `[x, y]`. */
function formatGroundTruth(gt) {
  return (
    JSON.stringify(gt, null, 2).replace(/\[\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\]/g, '[$1, $2]').replace(/\[\s*(\[[^\]]*\]),\s*(\[[^\]]*\]),\s*(\[[^\]]*\]),\s*(\[[^\]]*\])\s*\]/g, '[$1, $2, $3, $4]') +
    '\n'
  );
}

async function main() {
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : undefined;
  const { cv } = await loadOpenCV();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const gt = fs.existsSync(GT_FILE) ? JSON.parse(fs.readFileSync(GT_FILE, 'utf8')) : {};
  for (const f of FIXTURES) {
    if (only && f.name !== only) continue;
    const r = rng(f.seed);
    const [width, height] = f.size;
    const img = renderBackground(cv, r, width, height, f.bg);
    let quad = null;
    if (!f.noPage) {
      const page = renderPage(cv, r);
      quad = pageQuad(r, width, height, f.fill, f.jitter, !!f.landscape);
      composite(cv, img, page, quad, !!f.landscape);
      page.delete();
    }
    lighting(cv, r, img, f.light ?? 0.8);
    if (f.glare) glare(cv, r, img, quad);
    if (f.blur) cv.GaussianBlur(img, img, new cv.Size(0, 0), f.blur);
    // encode (RGBA for jpeg-js)
    const rgba = new cv.Mat();
    cv.cvtColor(img, rgba, cv.COLOR_BGR2RGBA);
    const { data } = jpeg.encode({ data: Buffer.from(rgba.data), width, height }, JPEG_QUALITY);
    fs.writeFileSync(path.join(OUT_DIR, f.name), data);
    rgba.delete();
    img.delete();

    const flags = quad ? { blurry: false, glare: false, tooSmall: true, ...(f.flags ?? {}) } : undefined;
    const paperFormat = f.paperFormat ?? 'auto';
    gt[f.name] = {
      corners: quad ? quad.map((p) => [p.x, p.y]) : null,
      found: !!quad,
      synthetic: true,
      ...(flags ? { flags } : {}),
      ...(quad ? { warp: { paperFormat, ...warpSize(quad, paperFormat) } } : {}),
    };
    console.log(`${f.name}: ${width}x${height}, ${(data.length / 1024).toFixed(0)} KiB`);
  }
  const sorted = Object.fromEntries(Object.keys(gt).sort().map((k) => [k, gt[k]]));
  fs.writeFileSync(GT_FILE, formatGroundTruth(sorted));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
