/**
 * OpenCV fallback algorithms, as pure functions on OpenCV.js `Mat`s.
 *
 * This file follows docs/algorithm.md step by step (same constants, same order, same OpenCV flags as the
 * Android implementation). It has no DOM dependency: it runs in the Web Worker, on the main thread and in the
 * Node tests. Every `Mat` created here is released (`delete()`) before returning, except the returned ones.
 */
import type { Mat, OpenCV } from './cv';

export interface Pt {
  x: number;
  y: number;
}

// 1. detectPage
export const DETECT_LONG_SIDE = 1000;
export const MIN_AREA_RATIO = 0.2;
export const APPROX_EPSILON = 0.02;
export const MAX_CONTOURS = 10;
export const MAX_AREA_RATIO = 0.98;
export const BORDER_MARGIN = 0.01;

// 2. warpPage
export const DEFAULT_MAX_SIZE = 3508;
export const DEFAULT_QUALITY = 92;
export const A4_RATIO = Math.SQRT2;

// 3. enhancePage
export const BG_LONG_SIDE = 1024;
export const BG_KERNEL_RATIO = 1 / 40;
export const BG_MEDIAN = 21;
export const STRETCH_LOW = 0.005;
export const UNSHARP_SIGMA = 1.0;
export const UNSHARP_AMOUNT = 0.5;
export const QUALITY_LONG_SIDE = 1500;
export const DEFAULT_BLUR_THRESHOLD = 60;
export const GLARE_LEVEL = 250;
export const GLARE_RATIO = 0.01;
export const DEFAULT_MIN_LONG_SIDE = 2400;

export interface DetectResult {
  found: boolean;
  corners: Pt[];
  width: number;
  height: number;
  areaRatio: number;
}

export interface QualityResult {
  sharpness: number;
  blurry: boolean;
  glareRatio: number;
  glare: boolean;
  tooSmall: boolean;
}

/** `odd(n)` of docs/algorithm.md. */
export function odd(n: number): number {
  return n % 2 === 1 ? n : n + 1;
}

/** Smallest gray value whose cumulative histogram reaches `ratio` of the pixels (8-bit, 1 channel). */
export function percentile8U(gray: Mat, ratio: number): number {
  const data: Uint8Array = gray.data;
  const hist = new Uint32Array(256);
  for (const value of data) hist[value]++;
  const target = ratio * data.length;
  let cumul = 0;
  for (let v = 0; v < 256; v++) {
    cumul += hist[v];
    if (cumul >= target) return v;
  }
  return 255;
}

/**
 * Resize so that the longest side equals `longSide` (rounded), with `interpolation`.
 * When `upscale` is false and the image is already smaller, returns a clone (scale 1).
 */
export function resizeLong(
  cv: OpenCV,
  src: Mat,
  longSide: number,
  interpolation: number,
  upscale: boolean,
): { mat: Mat; scale: number } {
  const long = Math.max(src.cols, src.rows);
  let scale = longSide / long;
  if (scale >= 1 && !upscale) scale = 1;
  if (scale === 1) return { mat: src.clone(), scale: 1 };
  const dst = new cv.Mat();
  const size = new cv.Size(Math.round(src.cols * scale), Math.round(src.rows * scale));
  cv.resize(src, dst, size, 0, 0, interpolation);
  return { mat: dst, scale };
}

/** Step 0.3: RGBA (canvas `ImageData`) to BGR. The returned Mat must be deleted. */
export function rgbaToBgr(cv: OpenCV, rgba: Mat): Mat {
  const bgr = new cv.Mat();
  cv.cvtColor(rgba, bgr, cv.COLOR_RGBA2BGR);
  return bgr;
}

/** BGR to RGBA (for `ImageData`). The returned Mat must be deleted. */
export function bgrToRgba(cv: OpenCV, bgr: Mat): Mat {
  const rgba = new cv.Mat();
  cv.cvtColor(bgr, rgba, cv.COLOR_BGR2RGBA);
  return rgba;
}

/**
 * Step 1.6: order 4 points TL, TR, BR, BL.
 * TL = min(x + y), BR = max(x + y), TR = min(y − x), BL = max(y − x) (first point wins ties).
 */
export function orderCorners(points: Pt[]): Pt[] {
  const pick = (score: (p: Pt) => number, max: boolean): Pt => {
    let best = points[0];
    let bestScore = score(best);
    for (const p of points) {
      const s = score(p);
      if (max ? s > bestScore : s < bestScore) {
        best = p;
        bestScore = s;
      }
    }
    return best;
  };
  return [
    pick((p) => p.x + p.y, false),
    pick((p) => p.y - p.x, false),
    pick((p) => p.x + p.y, true),
    pick((p) => p.y - p.x, true),
  ];
}

/** Image corners (TL, TR, BR, BL), used when no page is found. */
export function imageCorners(width: number, height: number): Pt[] {
  return [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: width - 1, y: height - 1 },
    { x: 0, y: height - 1 },
  ];
}

interface Candidate {
  points: Pt[];
  area: number;
}

/** Step 4: candidates of one edge map. */
function collectCandidates(cv: OpenCV, edges: Mat, imageArea: number, strong: Candidate[], weak: Candidate[]): void {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const all: { index: number; area: number }[] = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      all.push({ index: i, area: cv.contourArea(c) });
      c.delete();
    }
    // Stable sort, largest first
    all.sort((a, b) => b.area - a.area || a.index - b.index);
    const minArea = MIN_AREA_RATIO * imageArea;
    for (const { index, area } of all.slice(0, MAX_CONTOURS)) {
      const contour = contours.get(index);
      const approx = new cv.Mat();
      try {
        cv.approxPolyDP(contour, approx, APPROX_EPSILON * cv.arcLength(contour, true), true);
        const approxArea = approx.rows === 4 ? cv.contourArea(approx) : 0;
        if (approx.rows === 4 && cv.isContourConvex(approx) && approxArea >= minArea) {
          const d: Int32Array = approx.data32S;
          const points: Pt[] = [];
          for (let k = 0; k < 4; k++) points.push({ x: d[2 * k], y: d[2 * k + 1] });
          strong.push({ points, area: approxArea });
        } else if (area >= minArea) {
          const rect = cv.minAreaRect(contour);
          const pts: Pt[] = cv.RotatedRect.points(rect).map((p: Pt) => ({ x: p.x, y: p.y }));
          weak.push({ points: pts, area: rect.size.width * rect.size.height });
        }
      } finally {
        approx.delete();
        contour.delete();
      }
    }
  } finally {
    contours.delete();
    hierarchy.delete();
  }
}

/**
 * Step 5: `true` if one side of the quadrilateral lies on an image side (both ends within
 * BORDER_MARGIN × long side of the same image side): the shape is cut by the image border, it is background.
 */
export function touchesBorder(points: Pt[], width: number, height: number): boolean {
  const m = BORDER_MARGIN * Math.max(width, height);
  const sides = [
    (p: Pt) => p.x <= m,
    (p: Pt) => p.x >= width - 1 - m,
    (p: Pt) => p.y <= m,
    (p: Pt) => p.y >= height - 1 - m,
  ];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (sides.some((onSide) => onSide(a) && onSide(b))) return true;
  }
  return false;
}

/** Step 5: largest candidate below MAX_AREA_RATIO of the image, not cut by the image border. */
function bestCandidate(candidates: Candidate[], width: number, height: number): Candidate | undefined {
  const imageArea = width * height;
  let best: Candidate | undefined;
  for (const c of candidates) {
    if (c.area >= MAX_AREA_RATIO * imageArea) continue;
    if (touchesBorder(c.points, width, height)) continue;
    if (!best || c.area > best.area) best = c;
  }
  return best;
}

/** 1. `detectPage` on a BGR image. */
export function detectPageMat(cv: OpenCV, src: Mat): DetectResult {
  const width = src.cols;
  const height = src.rows;
  const { mat: small, scale } = resizeLong(cv, src, DETECT_LONG_SIDE, cv.INTER_AREA, false);
  const gray = new cv.Mat();
  const canny = new cv.Mat();
  const mask = new cv.Mat();
  const kernel3 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const kernel9 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9));
  try {
    cv.cvtColor(small, gray, cv.COLOR_BGR2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    const imageArea = small.cols * small.rows;

    // A. Canny with automatic thresholds
    const m = percentile8U(gray, 0.5);
    const lower = Math.max(0, 0.66 * m);
    const upper = Math.min(255, 1.33 * m);
    cv.Canny(gray, canny, lower, upper, 3, false);
    cv.dilate(canny, canny, kernel3, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());

    // B. Bright paper mask
    cv.threshold(gray, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, kernel9);

    const strong: Candidate[] = [];
    const weak: Candidate[] = [];
    collectCandidates(cv, canny, imageArea, strong, weak);
    collectCandidates(cv, mask, imageArea, strong, weak);
    const best = bestCandidate(strong, small.cols, small.rows) ?? bestCandidate(weak, small.cols, small.rows);
    if (!best) {
      return { found: false, corners: imageCorners(width, height), width, height, areaRatio: 0 };
    }
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
    const corners = orderCorners(best.points).map((p) => ({
      x: clamp(p.x / scale, width - 1),
      y: clamp(p.y / scale, height - 1),
    }));
    return { found: true, corners, width, height, areaRatio: best.area / imageArea };
  } finally {
    small.delete();
    gray.delete();
    canny.delete();
    mask.delete();
    kernel3.delete();
    kernel9.delete();
  }
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** 2.1–2.3: output size of `warpPage`. */
export function warpSize(
  corners: Pt[],
  paperFormat: 'auto' | 'A4' = 'auto',
  maxSize: number = DEFAULT_MAX_SIZE,
): { width: number; height: number } {
  const [tl, tr, br, bl] = corners;
  let w = Math.max(dist(tr, tl), dist(br, bl));
  let h = Math.max(dist(bl, tl), dist(br, tr));
  if (paperFormat === 'A4') {
    const l = Math.max(w, h);
    if (h >= w) {
      h = l;
      w = l / A4_RATIO;
    } else {
      w = l;
      h = l / A4_RATIO;
    }
  }
  const long = Math.max(w, h);
  if (long > maxSize) {
    const s = maxSize / long;
    w *= s;
    h *= s;
  }
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
}

/** 2. `warpPage` on a BGR image. Returns a new BGR Mat. */
export function warpPageMat(
  cv: OpenCV,
  src: Mat,
  corners: Pt[],
  paperFormat: 'auto' | 'A4' = 'auto',
  maxSize: number = DEFAULT_MAX_SIZE,
): Mat {
  if (!corners || corners.length !== 4) throw new Error('corners: 4 points expected (TL, TR, BR, BL)');
  const { width: w, height: h } = warpSize(corners, paperFormat, maxSize);
  const srcPts = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    corners.reduce<number[]>((a, p) => a.concat(p.x, p.y), []),
  );
  const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w - 1, 0, w - 1, h - 1, 0, h - 1]);
  const matrix = cv.getPerspectiveTransform(srcPts, dstPts);
  const dst = new cv.Mat();
  try {
    cv.warpPerspective(src, dst, matrix, new cv.Size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
    return dst;
  } catch (e) {
    dst.delete();
    throw e;
  } finally {
    srcPts.delete();
    dstPts.delete();
    matrix.delete();
  }
}

/** 3.1–3.3: quality checks of a BGR page image (before enhancement). */
export function pageQualityMat(
  cv: OpenCV,
  src: Mat,
  blurThreshold: number = DEFAULT_BLUR_THRESHOLD,
  minLongSide: number = DEFAULT_MIN_LONG_SIDE,
): QualityResult {
  const long = Math.max(src.cols, src.rows);
  const interpolation = long > QUALITY_LONG_SIDE ? cv.INTER_AREA : cv.INTER_LINEAR;
  const { mat: resized } = resizeLong(cv, src, QUALITY_LONG_SIDE, interpolation, true);
  const gray = new cv.Mat();
  const lap = new cv.Mat();
  const mean = new cv.Mat();
  const stddev = new cv.Mat();
  const glareMask = new cv.Mat();
  const low = new cv.Mat(
    resized.rows,
    resized.cols,
    resized.type(),
    new cv.Scalar(GLARE_LEVEL, GLARE_LEVEL, GLARE_LEVEL, 0),
  );
  const high = new cv.Mat(resized.rows, resized.cols, resized.type(), new cv.Scalar(255, 255, 255, 0));
  try {
    cv.cvtColor(resized, gray, cv.COLOR_BGR2GRAY);
    cv.Laplacian(gray, lap, cv.CV_64F, 1, 1, 0, cv.BORDER_DEFAULT);
    cv.meanStdDev(lap, mean, stddev);
    const sd = stddev.doubleAt(0, 0);
    const sharpness = sd * sd;
    cv.inRange(resized, low, high, glareMask);
    const glareRatio = cv.countNonZero(glareMask) / (resized.rows * resized.cols);
    return {
      sharpness,
      blurry: sharpness < blurThreshold,
      glareRatio,
      glare: glareRatio > GLARE_RATIO,
      tooSmall: long < minLongSide,
    };
  } finally {
    resized.delete();
    gray.delete();
    lap.delete();
    mean.delete();
    stddev.delete();
    glareMask.delete();
    low.delete();
    high.delete();
  }
}

/** 3.4–3.7: white background, black point, unsharp mask. Returns a new BGR Mat (never binarized). */
export function enhancePageMat(cv: OpenCV, src: Mat): Mat {
  // 4. Background estimation
  const { mat: bg } = resizeLong(cv, src, BG_LONG_SIDE, cv.INTER_AREA, true);
  const k = odd(Math.round(BG_LONG_SIDE * BG_KERNEL_RATIO));
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(k, k));
  const background = new cv.Mat();
  const ones = new cv.Mat(src.rows, src.cols, src.type(), new cv.Scalar(1, 1, 1, 0));
  const out = new cv.Mat();
  const gray = new cv.Mat();
  const blur = new cv.Mat();
  let ok = false;
  try {
    cv.morphologyEx(bg, bg, cv.MORPH_CLOSE, kernel);
    cv.medianBlur(bg, bg, BG_MEDIAN);
    cv.resize(bg, background, new cv.Size(src.cols, src.rows), 0, 0, cv.INTER_LINEAR);
    // 5. Divide: out = min(255, src × 255 / max(background, 1))
    cv.max(background, ones, background);
    cv.divide(src, background, out, 255, -1);
    // 6. Black point
    cv.cvtColor(out, gray, cv.COLOR_BGR2GRAY);
    const lo = percentile8U(gray, STRETCH_LOW);
    if (lo > 0) {
      const alpha = 255 / (255 - lo);
      out.convertTo(out, -1, alpha, -lo * alpha);
    }
    // 7. Unsharp mask
    cv.GaussianBlur(out, blur, new cv.Size(0, 0), UNSHARP_SIGMA, UNSHARP_SIGMA, cv.BORDER_DEFAULT);
    cv.addWeighted(out, 1 + UNSHARP_AMOUNT, blur, -UNSHARP_AMOUNT, 0, out);
    ok = true;
    return out;
  } finally {
    bg.delete();
    kernel.delete();
    background.delete();
    ones.delete();
    if (!ok) out.delete();
    gray.delete();
    blur.delete();
  }
}
