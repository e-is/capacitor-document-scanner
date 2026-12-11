/**
 * The 3 operations of the OpenCV fallback, from an image Blob to plain results (+ JPEG Blobs).
 * Shared by the Web Worker (worker.ts) and the main-thread fallback (client.ts).
 */
import type { DetectPageResult, PageQuality } from '../definitions';

import {
  DEFAULT_BLUR_THRESHOLD,
  DEFAULT_MAX_SIZE,
  DEFAULT_MIN_LONG_SIDE,
  DEFAULT_QUALITY,
  detectPageMat,
  enhancePageMat,
  pageQualityMat,
  warpPageMat,
} from './algorithms';
import type { Pt } from './algorithms';
import { decodeToBgr, encodeJpeg } from './image-io';
import type { OpenCV } from './cv';

export interface WarpParams {
  corners: Pt[];
  paperFormat?: 'auto' | 'A4';
  maxSize?: number;
  quality?: number;
}

export interface EnhanceParams {
  quality?: number;
  blurThreshold?: number;
  minLongSide?: number;
}

export interface ImageBlobResult {
  blob: Blob;
  width: number;
  height: number;
}

export type OperationRequest =
  | { op: 'detectPage'; blob: Blob }
  | { op: 'warpPage'; blob: Blob; params: WarpParams }
  | { op: 'enhancePage'; blob: Blob; params: EnhanceParams };

export type OperationResult = DetectPageResult | ImageBlobResult | (ImageBlobResult & { quality: PageQuality });

export async function runOperation(cv: OpenCV, request: OperationRequest): Promise<OperationResult> {
  const src = await decodeToBgr(cv, request.blob);
  try {
    switch (request.op) {
      case 'detectPage':
        return detectPageMat(cv, src);
      case 'warpPage': {
        const { corners, paperFormat = 'auto', maxSize = DEFAULT_MAX_SIZE, quality = DEFAULT_QUALITY } = request.params;
        const out = warpPageMat(cv, src, corners, paperFormat, maxSize);
        try {
          return { blob: await encodeJpeg(cv, out, quality), width: out.cols, height: out.rows };
        } finally {
          out.delete();
        }
      }
      case 'enhancePage': {
        const {
          quality = DEFAULT_QUALITY,
          blurThreshold = DEFAULT_BLUR_THRESHOLD,
          minLongSide = DEFAULT_MIN_LONG_SIDE,
        } = request.params;
        const pageQuality = pageQualityMat(cv, src, blurThreshold, minLongSide);
        const out = enhancePageMat(cv, src);
        try {
          return {
            blob: await encodeJpeg(cv, out, quality),
            width: out.cols,
            height: out.rows,
            quality: pageQuality,
          };
        } finally {
          out.delete();
        }
      }
      default:
        throw new Error(`Unknown operation ${(request as { op: string }).op}`);
    }
  } finally {
    src.delete();
  }
}
