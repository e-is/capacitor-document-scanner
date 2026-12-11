---
name: opencv-upgrade
description: "Change the OpenCV version of the plugin: native Android dependency and OpenCV.js (WebAssembly) rebuild, kept equal to each other and to the SUMARiS app (ObsFish plugin). Use when the app bumps OpenCV or when a new OpenCV fixes a bug."
---

# OpenCV upgrade

OpenCV exists twice in this repository, and must have **the same version** everywhere:

| Where | How |
|-------|-----|
| Android native | `opencvVersion` default in `android/build.gradle` (the app overrides it in its `variables.gradle`) |
| Web (OpenCV.js) | `scripts/opencv-js/build.sh` (OpenCV git tag) → committed `wasm/opencv.js` + SHA-256 in `scripts/opencv-js/README.md` |
| Test app | `example-app/android/variables.gradle` (`opencvVersion`) |
| SUMARiS app | `android/variables.gradle` `opencvVersion`, shared by its ObsFish plugin and this plugin |

Why: a single `libopencv_java4.so` in the APK (Gradle keeps one `org.opencv:opencv` version), and identical
detection results on Android and on the web (`algorithm-parity` rule).

Steps (branch `chore/opencv-<version>`):

1. Check the release notes (`https://github.com/opencv/opencv/wiki/ChangeLog`) for changes in `imgproc` functions
   used by `docs/algorithm.md` (Canny, findContours, approxPolyDP, morphologyEx, warpPerspective, medianBlur…).
2. Check the version exists on Maven Central: `https://repo1.maven.org/maven2/org/opencv/opencv/`.
3. Bump `opencvVersion` (android/build.gradle default, example-app variables.gradle).
4. Rebuild OpenCV.js with the same tag (`scripts/opencv-js/README.md`: docker/Emscripten; the emsdk version
   compatible with that OpenCV tag is listed there), commit `wasm/opencv.js` and update its SHA-256 and size.
5. Run `npm test` and the Android instrumented tests on all fixtures; compare the corners with the previous
   version (small differences are expected, the tolerances must still hold).
6. `CHANGELOG.md` entry; tell the SUMARiS app maintainers to bump `opencvVersion` in the same release
   (ObsFish uses it too: ArUco markers).
