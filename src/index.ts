import { registerPlugin } from '@capacitor/core';

import type { DocumentScannerPlugin } from './definitions';

const loadWeb = () => import('./web').then((m) => new m.DocumentScannerWeb());

/**
 * `ios`: there is no native iOS code; Capacitor only loads a JS implementation on a native platform when it is
 * registered for that platform, so the web implementation (OpenCV.js in WKWebView) is registered for iOS too.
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
