import { WebPlugin } from '@capacitor/core';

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

/**
 * Web implementation: the Google ML Kit scanner is not available, the OpenCV fallback runs with OpenCV.js.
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

  async detectPage(_options: DetectPageOptions): Promise<DetectPageResult> {
    throw this.unimplemented('Not implemented yet.');
  }

  async warpPage(_options: WarpPageOptions): Promise<ImageResult> {
    throw this.unimplemented('Not implemented yet.');
  }

  async enhancePage(_options: EnhancePageOptions): Promise<EnhancePageResult> {
    throw this.unimplemented('Not implemented yet.');
  }
}
