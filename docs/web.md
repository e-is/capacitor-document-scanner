# Web implementation

On the web (and on iOS and Electron, where Capacitor uses the web implementation), only the **OpenCV fallback**
is available: `detectPage`, `warpPage`, `enhancePage`, with OpenCV.js (WebAssembly). The Google ML Kit scanner
is Android-only:

- `isScannerAvailable()` → `{ available: false, reason: 'unsupported-platform' }`;
- `installScanner()` and `scanDocument()` reject with an "unavailable" error.

The algorithms follow [algorithm.md](algorithm.md) step by step, with the same constants as the Android code.

## Files

| File | Role |
|------|------|
| `src/web.ts` | `DocumentScannerWeb`: fetches the input URI into a `Blob`, runs the operation, returns `blob:` URLs |
| `src/web/config.ts` | `configureDocumentScannerWeb()` (OpenCV.js URL, worker on/off) |
| `src/web/client.ts` | Backends: Web Worker (default) or main thread; loads OpenCV.js once, lazily |
| `src/web/worker.ts` | Worker entry: `init` (`importScripts(opencvUrl)`) and `run` messages |
| `src/web/worker-source.ts` | Placeholder; the build replaces it by the bundled worker source (`scripts/build-worker.mjs`) |
| `src/web/engine.ts` | Runs one operation on a decoded image (shared by both backends) |
| `src/web/image-io.ts` | Decode (`createImageBitmap(blob, { imageOrientation: 'from-image' })`) and JPEG encode |
| `src/web/algorithms.ts` | Pure OpenCV.js functions of algorithm.md (also run by the Node tests) |
| `src/web/cv.ts` | Waits for the OpenCV.js runtime (Promise, thenable module or `onRuntimeInitialized`) |
| `wasm/opencv.js` | Reduced OpenCV.js 4.12.0 build, see [scripts/opencv-js/README.md](../scripts/opencv-js/README.md) |

Flow of a call: `uri` → `fetch()` → `Blob` → (worker) `createImageBitmap` with the EXIF orientation applied →
`OffscreenCanvas` → `cv.matFromImageData` → BGR `Mat` → algorithm → JPEG `Blob` → `URL.createObjectURL()`.
Every `Mat` is `delete()`d in `finally` blocks (WebAssembly memory is not garbage-collected).

The returned `blob:` URLs live until the page is unloaded: call `URL.revokeObjectURL(uri)` when an image is no
longer needed.

## Worker

The worker is bundled at build time (rollup, IIFE, ~21 KiB) and embedded in the library as a string, then started
from a `blob:` URL: no extra file to serve, and it works with any bundler. Inside, OpenCV.js is loaded with
`importScripts(<absolute opencvUrl>)` (a relative URL would be resolved against the `blob:` URL).

The main-thread backend is used when `useWorker: false`, when `Worker` is missing, or when the
worker cannot start (for example a Content Security Policy without `worker-src blob:`). It injects a `<script>`
tag; the UI freezes during the processing (about 0.2–1.5 s per step for a 2000 px photo on a desktop).

## Serving OpenCV.js

The OpenCV.js file is **not** bundled in the JavaScript: copy `wasm/opencv.js` of the package into the app assets.
Default URL: `assets/document-scanner/opencv.js`, resolved against `document.baseURI`. It is loaded on the first
`detectPage`/`warpPage`/`enhancePage` call, once.

### Angular 21 (`@angular/build`)

`angular.json`, `architect.build.options.assets`:

```json
{
  "glob": "opencv.js",
  "input": "node_modules/@sumaris-net/capacitor-document-scanner/wasm",
  "output": "assets/document-scanner"
}
```

### Vite

Copy the file into the public dir (e.g. with `vite-plugin-static-copy`, or a small `fs.copyFileSync` in
`vite.config.ts` as in `example-app/vite.config.ts`) to `public/assets/document-scanner/opencv.js`.

### Other location (CDN, sub-path)

```ts
import { configureDocumentScannerWeb } from '@sumaris-net/capacitor-document-scanner';

configureDocumentScannerWeb({
  opencvUrl: '/static/opencv/opencv.js', // relative URLs are resolved against document.baseURI
  useWorker: true, // default
});
```

Call it before the first image call. A Content Security Policy needs `worker-src blob:` (worker) and
`script-src` allowing the OpenCV.js URL and `'wasm-unsafe-eval'` (WebAssembly compilation).

## Build

`npm run build`: docgen, `tsc`, `scripts/build-worker.mjs` (bundles `dist/esm/web/worker.js` and writes
`dist/esm/web/worker-source.js`), then rollup (`dist/plugin.js`, `dist/plugin.cjs.js`).

## Tests

- `npm test`: vitest, Node, `wasm/opencv.js`, all the shared fixtures of `test/fixtures/` with the "Parity checks"
  tolerances of algorithm.md (`test/web/fixtures.test.ts`). The images are decoded with `jpeg-js`/`pngjs` and the
  EXIF orientation applied by the test helper.
- `npm run test:browser` (after `npm run build`): Playwright + Chromium, the built plugin in a page, all fixtures,
  with the worker then on the main thread (`test/browser/run.mjs`). Playwright is pinned to the version matching
  the installed Chromium revision; do not run `playwright install` blindly.
- Test app: `cd example-app && npm install && npm start` (see the `test-app` skill).

## iOS

There is no native iOS code: the web implementation runs in WKWebView. Capacitor only loads a JS implementation on
a native platform when it is registered **for that platform**, so `src/index.ts` registers it for `web` and `ios`
(Electron, a custom platform, falls back to `web` by itself).

- Inputs: `file://` URIs and absolute paths (e.g. the `uri`/`path` of a `@capacitor/camera` photo) are converted
  with `Capacitor.convertFileSrc()` (`toFetchableUrl()` in `src/web.ts`); `capacitor://` and `blob:` URLs are read
  as is. Outputs are `blob:` URLs, as on the web.
- OpenCV.js is fetched by the main thread and given to the worker as a `blob:` URL: the worker never requests
  `capacitor://` itself.
- The worker needs `createImageBitmap` and `OffscreenCanvas` 2D (Safari 16.4+); on older iOS its init fails and
  the client runs OpenCV.js on the main thread (slower UI, same results).
- Serve `opencv.js` in the iOS app too (same web assets): unlike Android, iOS uses it.
- Tested with Playwright WebKit (`BROWSER=webkit npm run test:browser`, both backends). If the installed Playwright
  expects another WebKit revision, pass an installed one: `WEBKIT_PATH=~/.cache/ms-playwright/webkit-<rev>/pw_run.sh`.
  Not yet run on a real iPhone.

## Known limits

- Detection needs some contrast between the page and the background. A white page on a white or very light
  table (or held against a light shirt) is usually **not found**: the Canny thresholds derived from the median
  are too high and the Otsu mask merges paper and background. The user then places the corners by hand.
- Pages with tape or objects over the corners, or a stack of sheets, give an outline that includes them.
- `enhancePage` estimates the background with a 27 px closing on a 1024 px copy: very thick dark areas (large
  bold logos, black boxes) are taken as background and come out grey and noisy. Forms (thin strokes, pencil,
  ticks, highlights) are not affected.
