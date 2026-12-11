import { registerPlugin } from '@capacitor/core';

import type { DocumentScannerPlugin } from './definitions';

const loadWeb = () => import('./web').then((m) => new m.DocumentScannerWeb());

/**
 * `ios`: the native plugin (Swift) only implements the scanner methods (`isScannerAvailable`, `installScanner`,
 * `scanDocument`, listed in its `pluginMethods`); Capacitor sends the other methods (OpenCV fallback) to the JS
 * implementation registered for the platform, so the web implementation (OpenCV.js in WKWebView) is registered for
 * iOS too.
 * Electron (custom platform) falls back to `web` automatically.
 */
const DocumentScanner = registerPlugin<DocumentScannerPlugin>('DocumentScanner', {
  web: loadWeb,
  ios: loadWeb,
});

export * from './definitions';
export { configureDocumentScannerWeb } from './web/config';
export type { DocumentScannerWebConfig } from './web/config';
export { DocumentScanner };
