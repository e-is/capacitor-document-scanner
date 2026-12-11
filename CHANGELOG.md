# Changelog

## Unreleased

### Added

- Web implementation of the OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`) with a reduced OpenCV.js
  4.12.0 build (`wasm/opencv.js`, 2.57 MB), run in a Web Worker with a main-thread fallback.
- `configureDocumentScannerWeb({ opencvUrl, useWorker })` to set where OpenCV.js is served from.
- Shared test fixtures (`test/fixtures/`): synthetic generator and hand-annotated open-licence photos; Node
  (`npm test`) and browser (`npm run test:browser`) test suites.
- Test app: availability and install, ML Kit scan, OpenCV fallback with corner editor and comparison view.

### Changed

- `docs/algorithm.md`: candidates cut by the image border are rejected (`BORDER_MARGIN = 0.01`); percentile,
  image corners, clamping, EXIF and candidate selection order made explicit.
