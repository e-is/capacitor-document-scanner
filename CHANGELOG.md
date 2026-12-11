# Changelog

## Unreleased

First version, for Capacitor 8.

### Added

- Google ML Kit document scanner on Android (`isScannerAvailable`, `installScanner`, `scanDocument`), derived from
  Capawesome `@capacitor-mlkit/document-scanner` 8.2.2.
- OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`): native OpenCV 4.12.0 on Android; on the web (also used
  on iOS and Electron) a reduced OpenCV.js 4.12.0 build (`wasm/opencv.js`, 2.57 MB), run in a Web Worker with a
  main-thread fallback.
- `configureDocumentScannerWeb({ opencvUrl, useWorker })` to set where OpenCV.js is served from.
- Shared test fixtures (`test/fixtures/`): synthetic generator and hand-annotated open-licence photos; Node
  (`npm test`), browser (`npm run test:browser`) and Android instrumented test suites.
- iOS: native VisionKit document scanner (`isScannerAvailable`, `installScanner`, `scanDocument`; Swift, CocoaPods
  and SPM); the OpenCV methods run with the web implementation (OpenCV.js in WKWebView), registered for iOS; native
  `file://` URIs are read through `Capacitor.convertFileSrc()`; main-thread fallback when the worker lacks
  `OffscreenCanvas` (iOS < 16.4). Browser tests can run on WebKit (`BROWSER=webkit`); `npm run typecheck:ios`
  type-checks the Swift code on Linux.
- Web worker: loads OpenCV.js from its URL, else from a `blob:` copy (app schemes not served to workers).
  Documented Content Security Policy needs (`connect-src blob:`, `worker-src blob:`); `CSP=` option of the browser
  tests.
- Test app (`example-app/`): availability and install, ML Kit scan, OpenCV fallback with corner editor and
  comparison view.
