# Reduced OpenCV.js build

`build.sh` builds the `wasm/opencv.js` shipped in the npm package (`files`: `wasm/`): OpenCV.js with only the
functions used by [`docs/algorithm.md`](../../docs/algorithm.md), as a **single file** (WebAssembly embedded in
base64, `SINGLE_FILE=1`), loaded by the web implementation in a Web Worker (`importScripts`) or with a `<script>`
tag.

## Build

```bash
scripts/opencv-js/build.sh            # docker or rootless podman (detected), ~2 min
```

Environment variables: `OPENCV_VERSION` (default `4.12.0`), `EMSDK_VERSION` (`3.1.64`), `WORK_DIR`
(`scripts/opencv-js/.work`, git-ignored: OpenCV sources and build tree), `CONTAINER_ENGINE` (`docker` or
`podman`), `BUILD_FLAGS`.

Steps:

1. Download `https://github.com/opencv/opencv/archive/refs/tags/<OPENCV_VERSION>.tar.gz` into `WORK_DIR`.
2. Copy the whitelist [`opencv_js.config.py`](opencv_js.config.py) into `platforms/js/`.
3. Run, in the `emscripten/emsdk:<EMSDK_VERSION>` image:
   `emcmake python3 ./platforms/js/build_js.py build_js_docscanner --build_wasm --clean_build_dir
   --config=./platforms/js/opencv_js.docscanner.config.py --build_flags="-Oz -s ENVIRONMENT=web,worker,node"`
   with `-DBUILD_opencv_{dnn,features2d,flann,calib3d,photo,video,objdetect}=OFF` and examples/tests/perf off.
4. Copy `bin/opencv.js` to `wasm/opencv.js` and write `wasm/opencv.js.sha256`.

Whitelist (`opencv_js.config.py`):

- core: `addWeighted`, `divide`, `split`, `merge`, `mean`, `meanStdDev`, `countNonZero`, `inRange`, `subtract`,
  `multiply`, `convertScaleAbs`, `LUT`, `minMaxLoc`, `max`, `min`, `flip`, `rotate`, `transpose`, `setLogLevel`,
  `getLogLevel` (plus the `Mat` / `MatVector` / `Size` / `RotatedRect` bindings always generated);
- imgproc: `cvtColor`, `resize`, `GaussianBlur`, `Canny`, `dilate`, `threshold`, `morphologyEx`,
  `getStructuringElement`, `findContours`, `contourArea`, `arcLength`, `approxPolyDP`, `isContourConvex`,
  `minAreaRect`, `calcHist`, `getPerspectiveTransform`, `warpPerspective`, `Laplacian`, `medianBlur`.

A new OpenCV call in `src/web/algorithms.ts` must be added to the whitelist, then the build re-run (the Node test
suite fails with `cv.xxx is not a function` otherwise).

## Current build

| | |
|---|---|
| OpenCV | 4.12.0 (tarball sha256 `44c106d5bb47efec04e531fd93008b3fcd1d27138985c5baf4eafac0e1ec9e9d`) |
| Emscripten | emsdk 3.1.64 (`docker.io/emscripten/emsdk:3.1.64`, rootless podman) |
| Output | `wasm/opencv.js`, 2,565,067 bytes, sha256 `2b9b79f092997457b760ada026cd2e6901e6f9c28357ca4340b22ba3fbd26cb4` |
| Build time | 130 s (8-core desktop) |

Size comparison (single-file builds, uncompressed):

| Build | Size |
|---|---|
| this reduced build (4.12.0) | **2.57 MB** |
| full OpenCV.js 4.12.0 (`@techstark/opencv-js@4.12.0-release.1`) | 10.87 MB |
| full OpenCV.js 5.0.0 (`@techstark/opencv-js@5.0.0-release.1`) | 13.30 MB |

## Notes

- `-s FILESYSTEM=0` is not possible: `modules/js` links with `-s FORCE_FILESYSTEM=1`.
- OpenCV's CMake adds `-s MODULARIZE=1`: `require('wasm/opencv.js')` (Node) returns a **Promise** of the module;
  in a worker or page, `self.cv` / `window.cv` is set (`src/web/cv.ts` handles every form). Never `await` a module
  object that has a `then` method (Emscripten "thenable" modules resolve to themselves: infinite loop).
- Rootless podman needs `--userns=keep-id` so the files written in the mounted source tree belong to the user
  (the script does it). Engine detection reads `docker --version` into a variable (a `| grep -q` under
  `pipefail` breaks on SIGPIPE).
- OpenCV must be the **same version** as the native Android one (see the `opencv-upgrade` skill).
