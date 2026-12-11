# OpenCV fallback — algorithm specification

This file is the **single reference** of the fallback algorithms. The Android (Java, OpenCV native) and web
(TypeScript, OpenCV.js) implementations MUST follow it step by step, with the same parameters, so that both give
comparable results on the same images (checked by the shared fixtures in `test/fixtures/`).

Any change of a step or a parameter is made **here first**, then in both implementations, in the same commit.

Notations: `long` = longest side of an image, `odd(n)` = `n` if odd, else `n + 1`.

## 0. Image loading (all methods)

1. Decode the image (JPEG or PNG).
2. Apply the **EXIF orientation** (camera photos are often stored rotated). Every coordinate exchanged with the
   caller is expressed in the oriented image.
   - Android: `ExifInterface` (`androidx.exifinterface`), then rotate/flip the `Mat`.
   - Web: `createImageBitmap(blob, { imageOrientation: 'from-image' })`.
3. Convert to 3 channels BGR (`Mat` type `CV_8UC3`; drop alpha).

## 1. `detectPage` — page outline

Constants: `DETECT_LONG_SIDE = 1000`, `MIN_AREA_RATIO = 0.20`, `APPROX_EPSILON = 0.02`, `MAX_CONTOURS = 10`.

1. Resize to `long = DETECT_LONG_SIDE` (`INTER_AREA`; no upscale if smaller). Keep the scale factor `s`.
2. Gray (`COLOR_BGR2GRAY`), then `GaussianBlur` 5×5, sigma 0.
3. Build **two edge maps**, and collect candidates from both:
   - **A. Canny**, automatic thresholds: `m` = median of the blurred gray; `lower = max(0, 0.66 m)`,
     `upper = min(255, 1.33 m)`; then `dilate` with a 3×3 rectangle, 1 iteration (closes small gaps).
   - **B. Bright paper mask**: Otsu threshold (`THRESH_BINARY + THRESH_OTSU`) of the blurred gray, then
     `morphologyEx(MORPH_CLOSE)` with a 9×9 rectangle (removes the ink inside the page).
4. For each map: `findContours(RETR_LIST, CHAIN_APPROX_SIMPLE)`, keep the `MAX_CONTOURS` largest by `contourArea`.
   For each contour:
   1. `approxPolyDP(contour, APPROX_EPSILON × arcLength(contour, closed), closed)`.
   2. Candidate if it has **4 vertices**, is **convex** (`isContourConvex`) and its area ≥ `MIN_AREA_RATIO` × image area.
   3. Otherwise, if the contour area ≥ `MIN_AREA_RATIO` × image area, use the 4 points of its `minAreaRect` as a
      **weak candidate** (only used when no 4-vertex candidate exists).
5. Choose the candidate with the **largest area** (4-vertex candidates first, then weak ones).
   Reject a candidate whose area ≥ 0.98 × image area (it is the image border, not a page).
6. **Order the corners**: top-left = min(x + y), bottom-right = max(x + y), top-right = min(y − x),
   bottom-left = max(y − x).
7. Scale back to the source image (divide by `s`), clamp to the image bounds.
8. Result: `found = true`, `corners`, `areaRatio = candidate area / image area` (measured at step 1 size).
   If no candidate: `found = false`, `corners` = the image corners, `areaRatio = 0`.

## 2. `warpPage` — crop and straighten

Constants: default `maxSize = 3508` (A4 at 300 dpi), default `quality = 92`, `A4_RATIO = √2`.

1. `w = max(|TR − TL|, |BR − BL|)`, `h = max(|BL − TL|, |BR − TR|)` (Euclidean distances, source pixels).
2. If `paperFormat = 'A4'`: keep the longest measured side `L = max(w, h)`; the other side becomes `L / √2`
   (portrait if `h ≥ w`, else landscape).
3. If `max(w, h) > maxSize`: scale both down so that the longest side = `maxSize`. Never upscale.
   Round to integers.
4. `getPerspectiveTransform(corners → (0,0), (w−1,0), (w−1,h−1), (0,h−1))`, then
   `warpPerspective` with `INTER_CUBIC` and `BORDER_REPLICATE`.
5. Encode JPEG with `quality`.

## 3. `enhancePage` — white background, sharpening, quality

Constants: `BG_LONG_SIDE = 1024`, `BG_KERNEL_RATIO = 1/40`, `BG_MEDIAN = 21`, `STRETCH_LOW = 0.5 %`,
`UNSHARP_SIGMA = 1.0`, `UNSHARP_AMOUNT = 0.5`, `QUALITY_LONG_SIDE = 1500`, default `blurThreshold = 60`,
`GLARE_LEVEL = 250`, `GLARE_RATIO = 0.01`, default `minLongSide = 2400`.

Quality checks are measured on the **input** image (before enhancement):

1. **Sharpness**: resize to `long = QUALITY_LONG_SIDE` (`INTER_AREA`, or `INTER_LINEAR` when upscaling), gray,
   `Laplacian(CV_64F, ksize 1)`, **variance**. `blurry = sharpness < blurThreshold`.
2. **Glare**: ratio of pixels whose 3 channels are all ≥ `GLARE_LEVEL` (same resized image).
   `glare = glareRatio > GLARE_RATIO`. Heuristic: a very white, overexposed paper also counts as glare.
3. `tooSmall = long(input) < minLongSide`.

Enhancement (color is kept, **never binarized**):

4. **Background estimation**, per channel, on a copy resized to `long = BG_LONG_SIDE` (`INTER_AREA`):
   1. `k = odd(round(BG_LONG_SIDE × BG_KERNEL_RATIO))` (= 27); `morphologyEx(MORPH_CLOSE)` with an elliptic k×k
      kernel: removes the ink (dark strokes thinner than the kernel) and keeps the paper.
   2. `medianBlur(BG_MEDIAN)`.
   3. Resize back to the input size (`INTER_LINEAR`).
5. **Divide**: `out = min(255, input × 255 / max(background, 1))` per channel (`cv.divide` with scale 255, in
   floating point or with saturation). The paper becomes uniformly white; the ink keeps its hue.
6. **Black point**: on the gray of `out`, `lo` = value at the `STRETCH_LOW` percentile (histogram); apply
   `out = (out − lo) × 255 / (255 − lo)` to the 3 channels (saturated), only if `lo > 0`.
7. **Unsharp mask**: `blur = GaussianBlur(out, 0×0, UNSHARP_SIGMA)`;
   `out = addWeighted(out, 1 + UNSHARP_AMOUNT, blur, −UNSHARP_AMOUNT, 0)`.
8. Encode JPEG with `quality`.

## Parity checks

The shared fixtures (`test/fixtures/ground-truth.json`) are run by both implementations:

- `detectPage`: each corner within **2 % of the image diagonal** of the ground truth (synthetic images: 1 %).
- `warpPage`: output size within 1 px of the expected size.
- `enhancePage`: mean gray of the paper area ≥ 235 and ink still darker than 120 on the synthetic pages;
  `blurry`/`glare`/`tooSmall` flags as expected.
