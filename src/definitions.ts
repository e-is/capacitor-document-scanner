import type { PluginListenerHandle } from '@capacitor/core';

/**
 * A point, in pixels of the image it refers to (origin: top-left corner, after EXIF orientation).
 *
 * @since 8.0.0
 */
export interface Point {
  x: number;
  y: number;
}

/**
 * Why the native document scanner (Google ML Kit on Android, VisionKit on iOS) cannot be used.
 *
 * - `unsupported-platform`: web or Electron.
 * - `play-services-missing` (Android): Google Play services are missing or too old (e.g. Huawei devices).
 * - `module-not-installed` (Android): the scanner module is not downloaded yet: call `installScanner()`.
 * - `unsupported-device`: the device cannot run the scanner (Android: less than 1.7 GB of RAM; iOS: VisionKit
 *   reports the document camera as unsupported). The iOS simulator reports the scanner as available, but it
 *   has no camera: the scanner opens but cannot capture (scanDocument() may also reject with an AVFoundation
 *   error after a few seconds).
 *
 * @since 8.0.0
 */
export type ScannerUnavailableReason =
  'unsupported-platform' | 'play-services-missing' | 'module-not-installed' | 'unsupported-device';

/**
 * @since 8.0.0
 */
export interface IsScannerAvailableResult {
  /**
   * `true` if `scanDocument()` can be called now.
   */
  available: boolean;
  /**
   * Set when `available` is `false`.
   */
  reason?: ScannerUnavailableReason;
}

/**
 * Install states of the Google ML Kit scanner module (Android) (same values as Google's `InstallStatusUpdate`).
 *
 * @since 8.0.0
 */
export enum ScannerInstallState {
  UNKNOWN = 0,
  PENDING = 1,
  DOWNLOADING = 2,
  CANCELED = 3,
  COMPLETED = 4,
  FAILED = 5,
  INSTALLING = 6,
  DOWNLOAD_PAUSED = 7,
}

/**
 * @since 8.0.0
 */
export interface ScannerInstallProgressEvent {
  state: ScannerInstallState;
  /**
   * Download progress, from 0 to 100.
   */
  progress: number;
}

/**
 * Android only (VisionKit on iOS always offers crop and filters).
 *
 * - `BASE`: crop, rotate, reorder pages.
 * - `BASE_WITH_FILTER`: `BASE` + image filters (grayscale, auto enhancement).
 * - `FULL`: `BASE_WITH_FILTER` + ML image cleaning (stains, fingers). Receives Google's future features.
 *
 * @since 8.0.0
 */
export type ScannerMode = 'BASE' | 'BASE_WITH_FILTER' | 'FULL';

/**
 * @since 8.0.0
 */
export interface ScanDocumentOptions {
  /**
   * Allow importing pages from the photo gallery (Android only).
   *
   * @default false
   */
  galleryImportAllowed?: boolean;
  /**
   * Maximum number of pages. On iOS, VisionKit has no such option: the pages beyond the limit are dropped.
   *
   * @default 10
   */
  pageLimit?: number;
  /**
   * @default 'JPEG'
   */
  resultFormats?: 'JPEG' | 'PDF' | 'JPEG_PDF';
  /**
   * @default 'FULL'
   */
  scannerMode?: ScannerMode;
}

/**
 * @since 8.0.0
 */
export interface ScanDocumentResult {
  /**
   * `file://` URIs of the scanned pages (JPEG, in the app cache directory), in page order.
   * Set when `resultFormats` includes `JPEG`.
   */
  pages?: string[];
  /**
   * Set when `resultFormats` includes `PDF`.
   */
  pdf?: { uri: string; pageCount: number };
}

/**
 * @since 8.0.0
 */
export interface DetectPageOptions {
  /**
   * The image to analyse.
   * Android: `file://` or `content://` URI, or absolute file path.
   * iOS: `file://` URI (read through `Capacitor.convertFileSrc()`), `capacitor://` or `blob:` URL.
   * Web: `blob:`, `data:` or `http(s):` URL.
   */
  uri: string;
}

/**
 * @since 8.0.0
 */
export interface DetectPageResult {
  /**
   * `true` if a page outline was found. When `false`, `corners` are the image corners.
   */
  found: boolean;
  /**
   * The 4 page corners, in pixels of the source image (after EXIF orientation),
   * ordered top-left, top-right, bottom-right, bottom-left.
   */
  corners: Point[];
  /**
   * Width of the source image (after EXIF orientation), in pixels.
   */
  width: number;
  /**
   * Height of the source image (after EXIF orientation), in pixels.
   */
  height: number;
  /**
   * Area of the detected page divided by the image area (0 when not found).
   */
  areaRatio: number;
}

/**
 * @since 8.0.0
 */
export interface WarpPageOptions {
  /**
   * The source image (same formats as `DetectPageOptions.uri`).
   */
  uri: string;
  /**
   * The 4 page corners in the source image, ordered top-left, top-right, bottom-right, bottom-left
   * (typically from `detectPage()`, possibly adjusted by the user).
   */
  corners: Point[];
  /**
   * `A4`: force the A4 aspect ratio (√2), portrait or landscape from the measured sides.
   * `auto`: keep the measured aspect ratio.
   *
   * @default 'auto'
   */
  paperFormat?: 'auto' | 'A4';
  /**
   * Maximum length of the longest output side, in pixels (never upscaled beyond the measured size).
   *
   * @default 3508
   */
  maxSize?: number;
  /**
   * JPEG quality, from 0 to 100.
   *
   * @default 92
   */
  quality?: number;
}

/**
 * An image written by the plugin.
 *
 * @since 8.0.0
 */
export interface ImageResult {
  /**
   * Android: `file://` URI in the app cache directory. Web and iOS: `blob:` URL (revoke it when no longer needed).
   */
  uri: string;
  width: number;
  height: number;
}

/**
 * @since 8.0.0
 */
export interface EnhancePageOptions {
  /**
   * The (already warped) page image (same formats as `DetectPageOptions.uri`).
   */
  uri: string;
  /**
   * JPEG quality, from 0 to 100.
   *
   * @default 92
   */
  quality?: number;
  /**
   * Variance of the Laplacian below which the page is considered blurry.
   *
   * @default 60
   */
  blurThreshold?: number;
  /**
   * Minimal length of the longest side, in pixels (2400 px ≈ 200 dpi on A4).
   *
   * @default 2400
   */
  minLongSide?: number;
}

/**
 * Quality checks of a page photo. The page should be taken again when `blurry`, `glare` or `tooSmall` is `true`.
 *
 * @since 8.0.0
 */
export interface PageQuality {
  /**
   * Variance of the Laplacian of the page, measured at a fixed size (long side = 1500 px). Higher is sharper.
   */
  sharpness: number;
  blurry: boolean;
  /**
   * Ratio of saturated pixels (light reflections) in the source image.
   */
  glareRatio: number;
  glare: boolean;
  tooSmall: boolean;
}

/**
 * @since 8.0.0
 */
export interface EnhancePageResult extends ImageResult {
  quality: PageQuality;
}

/**
 * Scan paper documents with the native document scanner of the platform (Google ML Kit on Android with Google Play
 * services, VisionKit on iOS), and an OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`) on every platform:
 * native OpenCV on Android, OpenCV.js (WebAssembly) on iOS, the web and Electron.
 *
 * @since 8.0.0
 */
export interface DocumentScannerPlugin {
  /**
   * Check whether the native document scanner can be used now: Google ML Kit on Android, VisionKit on iOS.
   * Always `{ available: false, reason: 'unsupported-platform' }` on the web and Electron.
   *
   * @since 8.0.0
   */
  isScannerAvailable(): Promise<IsScannerAvailableResult>;

  /**
   * Android: download the Google ML Kit scanner module. Progress is notified by the `scannerInstallProgress` event;
   * the promise resolves when the install is completed.
   * iOS: resolves at once (VisionKit is part of the system). Web: rejects (unavailable).
   *
   * @since 8.0.0
   */
  installScanner(): Promise<void>;

  /**
   * Open the native document scanner: Google ML Kit on Android, VisionKit (`VNDocumentCameraViewController`) on
   * iOS. Rejects with code `CANCELED` when the user closes it. Web: rejects (unavailable).
   *
   * On Android, the system may destroy the app while the scanner is open: the promise then never resolves,
   * and the result is delivered by the `appRestoredResult` event of `@capacitor/app`
   * (`pluginId === 'DocumentScanner'`, `methodName === 'scanDocument'`).
   *
   * @since 8.0.0
   */
  scanDocument(options?: ScanDocumentOptions): Promise<ScanDocumentResult>;

  /**
   * Find the outline of a paper page in a photo (OpenCV fallback).
   *
   * @since 8.0.0
   */
  detectPage(options: DetectPageOptions): Promise<DetectPageResult>;

  /**
   * Crop and straighten a page (perspective transform) from its 4 corners (OpenCV fallback).
   *
   * @since 8.0.0
   */
  warpPage(options: WarpPageOptions): Promise<ImageResult>;

  /**
   * Flatten the lighting (white paper background, ink colors kept), lightly sharpen, and check the page quality.
   * Never binarizes the image. Used for the pages of both paths (ML Kit and fallback).
   *
   * @since 8.0.0
   */
  enhancePage(options: EnhancePageOptions): Promise<EnhancePageResult>;

  /**
   * Called while the Google ML Kit scanner module is installed (Android only).
   *
   * @since 8.0.0
   */
  addListener(
    eventName: 'scannerInstallProgress',
    listenerFunc: (event: ScannerInstallProgressEvent) => void,
  ): Promise<PluginListenerHandle>;

  /**
   * @since 8.0.0
   */
  removeAllListeners(): Promise<void>;
}
