# iOS implementation

| Method | Implementation |
|--------|----------------|
| `isScannerAvailable()` | Swift: `VNDocumentCameraViewController.isSupported` → `{ available: true }`, else `unsupported-device` (no camera). The simulator reports `{ available: true }` and opens the scanner, but has no camera: it cannot capture, and may fail after a few seconds (`Scan failed: … AVFoundationErrorDomain error -11800`) |
| `installScanner()` | Swift: resolves at once (VisionKit is part of iOS) |
| `scanDocument()` | Swift: VisionKit document camera (`VNDocumentCameraViewController`) |
| `detectPage()`, `warpPage()`, `enhancePage()` | the web implementation (OpenCV.js) in WKWebView, see [web.md](web.md) "iOS" |
| `scannerInstallProgress` event | never emitted |

The native plugin (`ios/Sources/DocumentScannerPlugin/DocumentScannerPlugin.swift`) only lists the three scanner
methods in `pluginMethods`: Capacitor sends the other calls to the JS implementation registered for `ios`
(`src/index.ts`). VisionKit is the iOS equivalent of the Google ML Kit scanner of Android: automatic edge detection,
crop, filters and multi-page capture, without any download.

## `scanDocument()`

- Presents `VNDocumentCameraViewController` on the bridge view controller (main thread); one scan at a time
  (`BUSY` otherwise).
- Done: the pages (at most `pageLimit`, the others are dropped: VisionKit has no limit option) are written in
  `Library/Caches/document-scanner/` as JPEG (quality 0.92) and/or a PDF (PDFKit), according to `resultFormats`;
  resolves `{ pages: ['file://…'], pdf: { uri, pageCount } }`.
- Cancelled: rejects with code `CANCELED` (as on Android). Error: rejects with the VisionKit error.
- Ignored options: `galleryImportAllowed`, `scannerMode` (Android only).
- The page files can be passed to `enhancePage()`: the web implementation reads `file://` URIs through
  `Capacitor.convertFileSrc()`.
- Pages cleaned by VisionKit are very white: like ML Kit pages, `enhancePage()` may flag them as `glare`; ignore
  this flag for native scanner pages.

## App setup

- `NSCameraUsageDescription` in `Info.plist`.
- CocoaPods: `pod 'EIsCapacitorDocumentScanner'` (added by `npx cap sync ios`); Swift Package Manager:
  `Package.swift` (product `EIsCapacitorDocumentScanner`). Frameworks: VisionKit, PDFKit. iOS 15+.
- Serve `opencv.js` in the web assets (fallback).

## Build and checks

- macOS: `npm run verify:ios` (`xcodebuild` of the Swift package), then the test app on a device: `cd example-app &&
  npx cap add ios && npx cap sync ios && npx cap open ios` (see the `test-app` skill).
- Linux (no Xcode): `scripts/ios/typecheck.sh` type-checks the Swift code against minimal stubs of UIKit, VisionKit,
  PDFKit and Capacitor (`scripts/ios/stubs/`) in the Swift container: syntax and types of our code only, not the real
  SDK signatures. Update the stubs when the code uses a new API.

Built with Xcode 16.3 (SPM and `pod lib lint`) and run on the iOS 18.4 simulator: native routing of the scanner
methods, VisionKit scanner opening, OpenCV fallback on `capacitor://` and `file://` images (results matching the
fixtures ground truth within 2 px). Not yet run on an iPhone (capture of real pages).
