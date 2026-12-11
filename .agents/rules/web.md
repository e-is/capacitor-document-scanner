---
paths:
  - "src/**"
  - "wasm/**"
  - "scripts/opencv-js/**"
  - "test/**"
  - "example-app/src/**"
---

## Web rules

See [docs/web.md](../../docs/web.md) for the files, the worker and how apps serve OpenCV.js.

### Build and tests

- Node 24 first in `PATH`. `npm run build` (docgen, tsc, worker bundle, rollup), `npm run lint`,
  `npm test` (vitest on Node, all fixtures), `npm run test:browser` (Playwright, worker and main thread).
- Playwright is pinned to the installed Chromium (1.64.0 ↔ chromium-1248): do not run `playwright install`.
- vitest 5 removed `poolOptions`: use `maxWorkers`.
- The tsc ESM output has extensionless imports: a static test server must add `.js`.

### OpenCV.js

- `wasm/opencv.js` is a reduced OpenCV 4.12.0 build (2.57 MB): rebuild it only with `scripts/opencv-js/`
  (see its README: emsdk 3.1.64, `-Oz`, module whitelist in `opencv_js.config.py`). A new OpenCV function used by the
  code must be added to the whitelist, then rebuilt and committed (record the sha256).
- Rootless podman: `--userns=keep-id`. `-s FILESYSTEM=0` cannot be used (FORCE_FILESYSTEM).
- OpenCV's CMake forces MODULARIZE: Node `require` returns a Promise.
- The Emscripten Module object has a `then` method: **never `await` it nor resolve a Promise with it** (infinite
  loop). Resolve with a wrapper `{ cv }`.
- Keep `wasm/` (and `dist/`) in `.prettierignore`: `prettier --write` would rewrite `opencv.js`.

### Code

- Images cross the API as URLs (`blob:`, `data:`, `http(s):`), never pixels. Results are `blob:` URLs: the caller
  revokes them.
- EXIF: `createImageBitmap(blob, { imageOrientation: 'from-image' })`, applied once.
- A Blob-URL worker needs an **absolute** `importScripts` URL; the default OpenCV.js URL
  `assets/document-scanner/opencv.js` is resolved against `document.baseURI`.
- iOS runs this code in WKWebView: keep it registered for `ios` in `src/index.ts`, convert native file URIs
  (`toFetchableUrl`), never let the worker fetch the app's own scheme, and run `BROWSER=webkit npm run test:browser`
  after a change (see docs/web.md "iOS").
- Constants and steps follow `docs/algorithm.md` (see `algorithm-parity`).

### Fixtures

- Only open-licence images, credited in `test/fixtures/ATTRIBUTIONS.md`; never real filled field forms
  (confidential). Synthetic ones come from `scripts/fixtures/generate-synthetic.mjs` (deterministic);
  `scripts/fixtures/update-warp.mjs` recomputes the expected warp sizes.
- Wikimedia's API returns 429 when hammered: space the requests.
- Known limit: bright paper on a bright background is often not detected (see docs/web.md, "Known limits").

### Platform routing (Capacitor 8)

- `registerPlugin` uses a JS implementation on a native platform only if one is registered for that platform key
  (hence `ios: loadWeb`); methods declared in the native plugin go to native, the others to the JS implementation.
- Custom platforms (Electron) fall back to `web`, and `Capacitor.isNativePlatform()` is **true** on Electron
  (`getPlatform() !== 'web'`): test `getPlatform()`, never `isNativePlatform()`, to choose a path.
- Convert only `file://` URIs on iOS (`convertFileSrc`); app-relative paths (`/assets/x.jpg`) stay as they are.

### CSP (Electron, strict apps)

The fallback needs `connect-src blob:` (fetch of `blob:` inputs), `worker-src blob:`, the OpenCV.js URL in
`script-src` and wasm compilation (`'wasm-unsafe-eval'`). The worker tries `importScripts(<url>)` first, then a
`blob:` copy (blocked by most `script-src`). Check a policy with `CSP="<policy>" npm run test:browser` (`{origin}`
placeholder). WebKit: `BROWSER=webkit WEBKIT_PATH=<installed revision>` when Playwright wants a missing one.
