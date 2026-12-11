---
paths:
  - "docs/algorithm.md"
  - "android/src/**/*.java"
  - "src/web/**"
  - "test/fixtures/**"
---

## Algorithm parity (Android native ↔ web OpenCV.js)

- [`docs/algorithm.md`](../../docs/algorithm.md) is the **single reference**. Change it first, then both
  implementations **in the same commit**, then run both test suites.
- Same constants, same order of operations, same OpenCV flags (interpolation, border, morphology shapes).
  Name the constants identically in Java and TypeScript (e.g. `DETECT_LONG_SIDE`) so they can be grepped.
- OpenCV must be the **same version** on both sides (see the `opencv-upgrade` skill): different versions give
  slightly different Canny/contours results.
- Coordinates exchanged with the caller are in pixels of the **EXIF-oriented** source image, corners ordered
  TL, TR, BR, BL.
- Tests: `test/fixtures/ground-truth.json` is run by the web suite (`npm test`) and by the Android instrumented
  tests. A new fixture must pass on both; tolerances are listed in docs/algorithm.md "Parity checks".
- Real fixture photos: open licences only (CC0, CC-BY, CC-BY-SA, public domain), attribution in
  `test/fixtures/ATTRIBUTIONS.md`, corners annotated by hand (never copied from the detector output).
  Never add confidential images (e.g. real filled ObsMer/ObsVentes forms).
