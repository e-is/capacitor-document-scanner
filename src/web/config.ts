/**
 * Configuration of the web implementation (OpenCV.js fallback).
 *
 * @since 8.0.0
 */
export interface DocumentScannerWebConfig {
  /**
   * URL of the OpenCV.js file (the reduced build shipped in `wasm/opencv.js` of this package, to be copied in the
   * app assets). Relative URLs are resolved against `document.baseURI`.
   *
   * @default 'assets/document-scanner/opencv.js'
   */
  opencvUrl?: string;
  /**
   * Run the image processing in a Web Worker (recommended: the UI stays responsive).
   * Falls back to the main thread when workers are not available (or blocked by a Content Security Policy:
   * the worker is created from a `blob:` URL, allow `worker-src blob:`).
   *
   * @default true
   */
  useWorker?: boolean;
}

export const DEFAULT_OPENCV_URL = 'assets/document-scanner/opencv.js';

const config: Required<DocumentScannerWebConfig> = {
  opencvUrl: DEFAULT_OPENCV_URL,
  useWorker: true,
};

/**
 * Configure the web implementation of the document scanner. Call it before the first `detectPage`, `warpPage` or
 * `enhancePage` call (OpenCV.js is loaded once, on first use).
 *
 * @since 8.0.0
 */
export function configureDocumentScannerWeb(options: DocumentScannerWebConfig): void {
  if (options.opencvUrl !== undefined) config.opencvUrl = options.opencvUrl;
  if (options.useWorker !== undefined) config.useWorker = options.useWorker;
}

export function getDocumentScannerWebConfig(): Readonly<Required<DocumentScannerWebConfig>> {
  return config;
}
