/**
 * Node test helpers: load the reduced OpenCV.js build (wasm/opencv.js), decode the fixture images with pure-JS
 * decoders (jpeg-js, pngjs), apply the EXIF orientation (the browser does it with createImageBitmap).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

import { rgbaToBgr } from '../../src/web/algorithms';
import type { Mat, OpenCV } from '../../src/web/opencv';
import { whenOpenCVReady } from '../../src/web/opencv';

export const ROOT = path.resolve(__dirname, '../..');
export const FIXTURES_DIR = path.join(ROOT, 'test/fixtures');
export const IMAGES_DIR = path.join(FIXTURES_DIR, 'images');

export interface GroundTruthEntry {
  corners: [number, number][] | null;
  found: boolean;
  synthetic: boolean;
  flags?: { blurry?: boolean; glare?: boolean; tooSmall?: boolean };
  warp?: { paperFormat: 'A4' | 'auto'; width: number; height: number };
}

export function readGroundTruth(): Record<string, GroundTruthEntry> {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, 'ground-truth.json'), 'utf8'));
}

let cvPromise: Promise<{ cv: OpenCV }> | undefined;

export function loadOpenCV(): Promise<{ cv: OpenCV }> {
  if (!cvPromise) {
    const require = createRequire(__filename);
    const cv = require(path.join(ROOT, 'wasm/opencv.js'));
    cvPromise = whenOpenCVReady(cv);
  }
  return cvPromise;
}

/** EXIF orientation (1–8) of a JPEG, 1 if absent. */
export function exifOrientation(buf: Buffer): number {
  if (buf.readUInt16BE(0) !== 0xffd8) return 1;
  let offset = 2;
  while (offset + 4 < buf.length) {
    const marker = buf.readUInt16BE(offset);
    const size = buf.readUInt16BE(offset + 2);
    if (marker === 0xffe1 && buf.toString('ascii', offset + 4, offset + 8) === 'Exif') {
      const tiff = offset + 10;
      const le = buf.toString('ascii', tiff, tiff + 2) === 'II';
      const u16 = (o: number) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
      const u32 = (o: number) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
      const ifd = tiff + u32(tiff + 4);
      const count = u16(ifd);
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        if (u16(entry) === 0x0112) return u16(entry + 8);
      }
      return 1;
    }
    if (marker === 0xffda) break;
    offset += 2 + size;
  }
  return 1;
}

/** Apply an EXIF orientation to a Mat (returns a new Mat). */
export function applyOrientation(cv: OpenCV, src: Mat, orientation: number): Mat {
  const dst = new cv.Mat();
  switch (orientation) {
    case 2:
      cv.flip(src, dst, 1);
      break;
    case 3:
      cv.rotate(src, dst, cv.ROTATE_180);
      break;
    case 4:
      cv.flip(src, dst, 0);
      break;
    case 5:
      cv.transpose(src, dst);
      break;
    case 6:
      cv.rotate(src, dst, cv.ROTATE_90_CLOCKWISE);
      break;
    case 7:
      cv.transpose(src, dst);
      cv.rotate(dst, dst, cv.ROTATE_180);
      break;
    case 8:
      cv.rotate(src, dst, cv.ROTATE_90_COUNTERCLOCKWISE);
      break;
    default:
      src.copyTo(dst);
  }
  return dst;
}

/** Decode a fixture image to a BGR Mat (EXIF orientation applied). */
export function readImage(cv: OpenCV, file: string): Mat {
  const buf = fs.readFileSync(path.join(IMAGES_DIR, file));
  let rgba: { data: Uint8Array; width: number; height: number };
  let orientation = 1;
  if (file.toLowerCase().endsWith('.png')) {
    rgba = PNG.sync.read(buf);
  } else {
    rgba = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
    orientation = exifOrientation(buf);
  }
  const rgbaMat = cv.matFromImageData({ data: rgba.data, width: rgba.width, height: rgba.height });
  const bgr = rgbaToBgr(cv, rgbaMat);
  rgbaMat.delete();
  if (orientation === 1) return bgr;
  const oriented = applyOrientation(cv, bgr, orientation);
  bgr.delete();
  return oriented;
}

/** Mean of a 1-channel 8-bit Mat region. */
export function meanOf(gray: Mat, x: number, y: number, w: number, h: number): number {
  const data: Uint8Array = gray.data;
  let sum = 0;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) sum += data[j * gray.cols + i];
  return sum / (w * h);
}
