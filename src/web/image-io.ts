/**
 * Image decoding / encoding with the browser APIs, usable in a Web Worker (OffscreenCanvas) and on the main thread
 * (HTMLCanvasElement fallback).
 */
import { bgrToRgba, rgbaToBgr } from './algorithms';
import type { Mat, OpenCV } from './cv';

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function createCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: AnyCanvas): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) throw new Error('Canvas 2D context not available');
  return ctx;
}

/**
 * docs/algorithm.md step 0: decode (JPEG, PNG...), apply the EXIF orientation, convert to BGR.
 * The returned Mat must be deleted.
 */
export async function decodeToBgr(cv: OpenCV, blob: Blob): Promise<Mat> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const { width, height } = bitmap;
    const canvas = createCanvas(width, height);
    const ctx = context2d(canvas);
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);
    const rgba = cv.matFromImageData(imageData);
    try {
      return rgbaToBgr(cv, rgba);
    } finally {
      rgba.delete();
    }
  } finally {
    bitmap.close();
  }
}

/** Encode a BGR Mat as JPEG. `quality` from 0 to 100. */
export async function encodeJpeg(cv: OpenCV, bgr: Mat, quality: number): Promise<Blob> {
  const rgba = bgrToRgba(cv, bgr);
  let imageData: ImageData;
  try {
    imageData = new ImageData(new Uint8ClampedArray(rgba.data), rgba.cols, rgba.rows);
  } finally {
    rgba.delete();
  }
  const canvas = createCanvas(imageData.width, imageData.height);
  context2d(canvas).putImageData(imageData, 0, 0);
  const q = Math.min(100, Math.max(0, quality)) / 100;
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality: q });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('JPEG encoding failed'))),
      'image/jpeg',
      q,
    ),
  );
}
