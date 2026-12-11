/**
 * Runs the OpenCV fallback (src/web/algorithms.ts, reduced wasm/opencv.js build) on every fixture of
 * test/fixtures/ground-truth.json, with the tolerances of docs/algorithm.md "Parity checks".
 */
import { beforeAll, describe, expect, it } from 'vitest';

import {
  detectPageMat,
  enhancePageMat,
  pageQualityMat,
  percentile8U,
  warpPageMat,
  warpSize,
} from '../../src/web/algorithms';
import type { Pt } from '../../src/web/algorithms';
import type { OpenCV } from '../../src/web/cv';

import { loadOpenCV, meanOf, readGroundTruth, readImage } from './helpers';

const GT = readGroundTruth();
const entries = Object.entries(GT);
let cv: OpenCV;

beforeAll(async () => {
  ({ cv } = await loadOpenCV());
});

const toPts = (c: [number, number][]): Pt[] => c.map(([x, y]) => ({ x, y }));

describe('ground truth', () => {
  it('has fixtures', () => {
    expect(entries.length).toBeGreaterThanOrEqual(17);
    expect(entries.filter(([, e]) => !e.synthetic).length).toBeGreaterThanOrEqual(5);
  });
});

describe.each(entries)('%s', (file, gt) => {
  it('detectPage', () => {
    const src = readImage(cv, file);
    try {
      const res = detectPageMat(cv, src);
      expect(res.width).toBe(src.cols);
      expect(res.height).toBe(src.rows);
      expect(res.found, `found (areaRatio ${res.areaRatio.toFixed(3)})`).toBe(gt.found);
      if (!gt.found || !gt.corners) {
        expect(res.areaRatio).toBe(0);
        return;
      }
      const diag = Math.hypot(src.cols, src.rows);
      const tolerance = (gt.synthetic ? 0.01 : 0.02) * diag;
      const errors = res.corners.map((p, i) => Math.hypot(p.x - gt.corners![i][0], p.y - gt.corners![i][1]));
      const detail = `corners ${JSON.stringify(res.corners.map((p) => [Math.round(p.x), Math.round(p.y)]))}, errors ${errors
        .map((e) => e.toFixed(1))
        .join(', ')} px, tolerance ${tolerance.toFixed(1)} px`;
      expect(Math.max(...errors), detail).toBeLessThanOrEqual(tolerance);
      expect(res.areaRatio).toBeGreaterThan(0.2);
    } finally {
      src.delete();
    }
  });

  it.runIf(gt.found)('warpPage', () => {
    const src = readImage(cv, file);
    try {
      const corners = toPts(gt.corners!);
      const paperFormat = gt.warp?.paperFormat ?? 'auto';
      const expected = gt.warp ?? { paperFormat, ...warpSize(corners, paperFormat) };
      const out = warpPageMat(cv, src, corners, paperFormat);
      try {
        expect(Math.abs(out.cols - expected.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(out.rows - expected.height)).toBeLessThanOrEqual(1);
        expect(out.type()).toBe(cv.CV_8UC3);
      } finally {
        out.delete();
      }
    } finally {
      src.delete();
    }
  });

  it.runIf(!!gt.flags)('enhancePage quality flags', () => {
    // Flags are checked on the page warped with the ground-truth corners (what enhancePage receives),
    // or on the whole image when there is no page.
    const src = readImage(cv, file);
    const page = gt.corners ? warpPageMat(cv, src, toPts(gt.corners), gt.warp?.paperFormat ?? 'auto') : src.clone();
    try {
      const q = pageQualityMat(cv, page);
      const detail = `sharpness ${q.sharpness.toFixed(1)}, glareRatio ${q.glareRatio.toFixed(4)}, size ${page.cols}x${page.rows}`;
      console.log(`${file}: ${detail}`);
      for (const flag of ['blurry', 'glare', 'tooSmall'] as const) {
        if (gt.flags![flag] !== undefined) expect(q[flag], `${flag}: ${detail}`).toBe(gt.flags![flag]);
      }
    } finally {
      src.delete();
      page.delete();
    }
  });

  it.runIf(gt.found)('enhancePage output', () => {
    const src = readImage(cv, file);
    const page = warpPageMat(cv, src, toPts(gt.corners!), gt.warp?.paperFormat ?? 'auto');
    const out = enhancePageMat(cv, page);
    const gray = new cv.Mat();
    try {
      expect(out.cols).toBe(page.cols);
      expect(out.rows).toBe(page.rows);
      expect(out.type()).toBe(cv.CV_8UC3);
      cv.cvtColor(out, gray, cv.COLOR_BGR2GRAY);
      // Never binarized: many gray levels remain
      const levels = new Set<number>(gray.data);
      expect(levels.size).toBeGreaterThan(64);
      if (gt.synthetic) {
        // Paper: the synthetic pages keep a blank margin of 5 %: bands between 1.5 % and 4 % from each edge
        const w = gray.cols;
        const h = gray.rows;
        const bx = Math.round(w * 0.015);
        const by = Math.round(h * 0.015);
        const bw = Math.round(w * 0.025);
        const bh = Math.round(h * 0.025);
        const bands = [
          meanOf(gray, bx, by, w - 2 * bx, bh), // top
          meanOf(gray, bx, h - by - bh, w - 2 * bx, bh), // bottom
          meanOf(gray, bx, by, bw, h - 2 * by), // left
          meanOf(gray, w - bx - bw, by, bw, h - 2 * by), // right
        ];
        expect(Math.min(...bands), `paper bands ${bands.map((b) => b.toFixed(1)).join(', ')}`).toBeGreaterThanOrEqual(
          235,
        );
        // Ink: the darkest 1 % of the page stays darker than 120
        expect(percentile8U(gray, 0.01)).toBeLessThan(120);
      }
    } finally {
      src.delete();
      page.delete();
      out.delete();
      gray.delete();
    }
  });
});
