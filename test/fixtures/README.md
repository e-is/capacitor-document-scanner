# Shared test fixtures

Images and expected results run by **both** implementations of the OpenCV fallback:

- web: `npm test` (`test/web/fixtures.test.ts`, Node + `wasm/opencv.js`) and `npm run test:browser` (Chromium,
  worker and main thread);
- Android: instrumented tests (`android/src/androidTest`), which read the same files.

Tolerances: see "Parity checks" in [`docs/algorithm.md`](../../docs/algorithm.md).

## Files

- `images/`: `synthetic-*.jpg` (generated) and `photo-*.jpg` (real photos, see [ATTRIBUTIONS.md](ATTRIBUTIONS.md)).
- `ground-truth.json`: one entry per image.

```jsonc
{
  "<file>": {
    "corners": [[x, y], [x, y], [x, y], [x, y]], // TL, TR, BR, BL in pixels of the EXIF-oriented image, or null
    "found": true,          // expected detectPage().found
    "synthetic": false,     // corner tolerance: 1 % of the diagonal (synthetic) or 2 % (real)
    "flags": { "blurry": false, "glare": false, "tooSmall": true }, // optional; only the keys present are checked
    "warp": { "paperFormat": "auto", "width": 1885, "height": 1361 } // expected warpPage size (default maxSize)
  }
}
```

`flags` are checked on the page warped with the ground-truth corners, or on the whole image when there is no page.

## Synthetic images

`npm run fixtures:synthetic` (`scripts/fixtures/generate-synthetic.mjs`) renders A4 pages (text, table, pencil,
blue and red ink, highlight, ticks, signature) on wood, light or cluttered backgrounds, with perspective,
shading, blur and glare, and writes their exact corners. It is deterministic (seeded PRNG): re-running it gives
the same files.

## Adding a real photo

1. Open licences only: CC0, CC BY, CC BY-SA, public domain. Never confidential images (e.g. real filled
   ObsMer/ObsVentes forms).
2. A paper page fully visible (4 corners), not cut by the image border.
3. Apply the EXIF orientation, resize to a long side ≤ 2000 px, strip metadata (only
   `photo-form-card-blue.jpg` keeps an EXIF orientation, on purpose).
4. Annotate the 4 corners **by hand** on zoomed crops (never copy the detector output), in oriented pixels.
5. Add the entry to `ground-truth.json`, then `node scripts/fixtures/update-warp.mjs` (computes `warp`, formats
   the file).
6. Add the attribution to `ATTRIBUTIONS.md`, run `npm test` and the Android instrumented tests.

Real photos where the paper and the background are both bright (white page on a light table, paper held against
a white shirt) are **not detected** by the current algorithm (Canny thresholds from the median are too high,
Otsu merges paper and background); they were left out of the fixtures. See `docs/web.md` "Known limits".
