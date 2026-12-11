import { Capacitor, WebPlugin } from '@capacitor/core';

import type {
  DetectPageOptions,
  DetectPageResult,
  DocumentScannerPlugin,
  EnhancePageOptions,
  EnhancePageResult,
  ImageResult,
  IsScannerAvailableResult,
  ScanDocumentResult,
  WarpPageOptions,
} from './definitions';
import { getBackend } from './web/client';
import type { ImageBlobResult } from './web/engine';

/**
 * Web implementation: the Google ML Kit scanner is not available, the OpenCV fallback runs with OpenCV.js
 * (WebAssembly), in a Web Worker when possible. See docs/web.md.
 */
export class DocumentScannerWeb extends WebPlugin implements DocumentScannerPlugin {
  async isScannerAvailable(): Promise<IsScannerAvailableResult> {
    return { available: false, reason: 'unsupported-platform' };
  }

  async installScanner(): Promise<void> {
    throw this.unavailable('The Google ML Kit document scanner is only available on Android.');
  }

  async scanDocument(): Promise<ScanDocumentResult> {
    throw this.unavailable('The Google ML Kit document scanner is only available on Android.');
  }

  async detectPage(options: DetectPageOptions): Promise<DetectPageResult> {
    const blob = await fetchImage(options?.uri);
    const backend = await getBackend();
    return (await backend.run({ op: 'detectPage', blob })) as DetectPageResult;
  }

  async warpPage(options: WarpPageOptions): Promise<ImageResult> {
    if (!options?.corners || options.corners.length !== 4) {
      throw new Error('corners: 4 points expected (top-left, top-right, bottom-right, bottom-left)');
    }
    const blob = await fetchImage(options.uri);
    const backend = await getBackend();
    const result = (await backend.run({
      op: 'warpPage',
      blob,
      params: {
        corners: options.corners.map((p) => ({ x: p.x, y: p.y })),
        paperFormat: options.paperFormat,
        maxSize: options.maxSize,
        quality: options.quality,
      },
    })) as ImageBlobResult;
    return toImageResult(result);
  }

  async enhancePage(options: EnhancePageOptions): Promise<EnhancePageResult> {
    const blob = await fetchImage(options?.uri);
    const backend = await getBackend();
    const result = (await backend.run({
      op: 'enhancePage',
      blob,
      params: { quality: options.quality, blurThreshold: options.blurThreshold, minLongSide: options.minLongSide },
    })) as EnhancePageResult & ImageBlobResult;
    return { ...toImageResult(result), quality: result.quality };
  }
}

async function fetchImage(uri: string | undefined): Promise<Blob> {
  if (!uri) throw new Error('uri is required');
  // A network error (e.g. a missing file:// file on iOS: WebKit only says "Load failed") names the image
  const response = await fetch(toFetchableUrl(uri)).catch((e: unknown) => {
    throw Object.assign(new Error(`Cannot read the image ${uri}: ${(e as Error)?.message ?? e}`), { cause: e });
  });
  if (!response.ok) throw new Error(`Cannot read the image ${uri}: HTTP ${response.status}`);
  return response.blob();
}

/**
 * On iOS (OpenCV methods run by this web implementation in WKWebView), native files (`file://` URIs, e.g. a
 * `@capacitor/camera` photo or a page of `scanDocument()`) are not readable by `fetch`: serve them through the
 * Capacitor scheme. Other URLs (`capacitor://`, `blob:`, `data:`, relative...) are read as is.
 */
export function toFetchableUrl(uri: string): string {
  if (Capacitor.getPlatform() === 'ios' && uri.startsWith('file://')) {
    return Capacitor.convertFileSrc(uri);
  }
  return uri;
}

function toImageResult(result: ImageBlobResult): ImageResult {
  return { uri: URL.createObjectURL(result.blob), width: result.width, height: result.height };
}
