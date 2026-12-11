# @e-is/capacitor-document-scanner

Capacitor 8 plugin to scan paper documents (e.g. field forms filled in by hand), on **every Capacitor platform**:

- the **native document scanner** of the platform when available: Google ML Kit on Android, VisionKit on iOS
  (automatic edge detection, crop, multi-page capture);
- an **OpenCV fallback** everywhere (photo → page detection → corners adjusted by the user → perspective
  correction, A4 option → white-background enhancement with quality checks), for devices without a native scanner
  and for the web;
- the same **enhancement and quality checks** (blur, glare, resolution) for the pages of both paths. Pages are never
  binarized: pencil, colours and faint ticks are kept.

## Platforms

| Method | Android | iOS | Web | Electron |
|--------|---------|-----|-----|----------|
| `isScannerAvailable()` | ✅ ML Kit (Play services, module, RAM) | ✅ VisionKit (`isSupported`) | ✅ `unsupported-platform` | ✅ `unsupported-platform` |
| `installScanner()` | ✅ downloads the ML Kit module | ✅ nothing to download | ❌ unavailable | ❌ unavailable |
| `scanDocument()` | ✅ ML Kit scanner | ✅ VisionKit scanner | ❌ unavailable | ❌ unavailable |
| `detectPage()`, `warpPage()`, `enhancePage()` | ✅ native OpenCV 4.12.0 | ✅ OpenCV.js in WKWebView | ✅ OpenCV.js (WebAssembly, Web Worker) | ✅ OpenCV.js |

- **Android**: minSdk 24; the ML Kit scanner needs Google Play services and 1.7 GB of RAM (it works on Google Play
  emulator images). See [docs/android.md](docs/android.md).
- **iOS**: iOS 15+, CocoaPods or Swift Package Manager; VisionKit needs a camera: on the simulator it opens
  but cannot capture (test on a device).
  See [docs/ios.md](docs/ios.md).
- **Web and Electron**: browsers with WebAssembly; the reduced OpenCV.js build (2.5 MB) is served by the app.
  See [docs/web.md](docs/web.md).

The OpenCV algorithms are specified once ([docs/algorithm.md](docs/algorithm.md)) and checked on shared test
images by the Android and web test suites (same corners within 3 px).

## Supported Capacitor versions

The plugin major version follows the Capacitor major version:

| Capacitor | Plugin | Install | Requirements | Branch |
|-----------|--------|---------|--------------|--------|
| 8 | 8.x | `npm install @e-is/capacitor-document-scanner@cap8` | Android: JDK 21, `minSdkVersion` 24, `compileSdkVersion` 36; iOS 15 | `main` |

Older majors, when they exist, are maintained on their own branch (`v<major>.x`); fixes are made on the oldest
supported branch, then merged forward.

## Install

```bash
npm install @e-is/capacitor-document-scanner
npx cap sync
```

## Usage

```ts
import { DocumentScanner } from '@e-is/capacitor-document-scanner';

const { available, reason } = await DocumentScanner.isScannerAvailable();
if (!available && reason === 'module-not-installed') await DocumentScanner.installScanner(); // Android

if (available) {
  // Native scanner (Android, iOS): file:// URIs of JPEG pages
  const { pages } = await DocumentScanner.scanDocument({ pageLimit: 10 });
} else {
  // Fallback, from a photo (e.g. @capacitor/camera)
  const detected = await DocumentScanner.detectPage({ uri: photoUri });
  // ... let the user adjust detected.corners ...
  const warped = await DocumentScanner.warpPage({ uri: photoUri, corners: detected.corners, paperFormat: 'A4' });
}
// Both paths: white background, sharpening, quality checks
const page = await DocumentScanner.enhancePage({ uri: pageUri });
if (page.quality.blurry || page.quality.tooSmall) {
  // ask the user to take the page again
}
```

Images always cross the bridge as URIs (`file://` on Android and for the native scanner pages, `blob:` URLs from the
OpenCV.js methods): revoke the `blob:` URLs when no longer needed.

## Platform setup

### Android

- Define `opencvVersion` in `android/variables.gradle` when another plugin of the app also uses OpenCV, so that the
  APK contains one OpenCV library (see [docs/android.md](docs/android.md)).
- Leave the web-only OpenCV.js out of the APK (2.5 MB) in `android/app/build.gradle`:

```groovy
android {
    aaptOptions {
        // Capacitor's default pattern + the web-only OpenCV.js folder
        ignoreAssetsPattern = '!.svn:!.git:!.ds_store:!*.scc:.*:!CVS:!thumbs.db:!picasa.ini:!*~:!<dir>document-scanner'
    }
}
```

### iOS

- `NSCameraUsageDescription` in `ios/App/App/Info.plist` (camera of the scanner and of the fallback photo).
- Serve OpenCV.js in the web assets (see below): on iOS the fallback runs in the WebView.

### Web, iOS and Electron: OpenCV.js

The OpenCV fallback runs with a reduced OpenCV.js build shipped in `wasm/opencv.js`. Copy it into the app assets, at
`assets/document-scanner/opencv.js` by default. For Angular (`angular.json`, build `assets`):

```json
{ "glob": "opencv.js", "input": "node_modules/@e-is/capacitor-document-scanner/wasm", "output": "assets/document-scanner" }
```

Another URL can be set with `configureDocumentScannerWeb({ opencvUrl })`. A Content Security Policy (e.g. Electron)
needs `connect-src blob:` and `worker-src blob:`; see [docs/web.md](docs/web.md) (worker, Vite, CSP, known limits).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) and the test app in [`example-app/`](example-app)
(the `test-app` skill). Verify: `npm run verify` (iOS on macOS only; on Linux `npm run typecheck:ios`).

## License

Apache-2.0. The Android ML Kit code derives from Capawesome `@capacitor-mlkit/document-scanner` (see
[NOTICE](NOTICE) and [docs/upstream-mlkit.md](docs/upstream-mlkit.md)).

## API

<docgen-index>

* [`isScannerAvailable()`](#isscanneravailable)
* [`installScanner()`](#installscanner)
* [`scanDocument(...)`](#scandocument)
* [`detectPage(...)`](#detectpage)
* [`warpPage(...)`](#warppage)
* [`enhancePage(...)`](#enhancepage)
* [`addListener('scannerInstallProgress', ...)`](#addlistenerscannerinstallprogress-)
* [`removeAllListeners()`](#removealllisteners)
* [Interfaces](#interfaces)
* [Type Aliases](#type-aliases)
* [Enums](#enums)

</docgen-index>

<docgen-api>
<!--Update the source file JSDoc comments and rerun docgen to update the docs below-->

Scan paper documents with the native document scanner of the platform (Google ML Kit on Android with Google Play
services, VisionKit on iOS), and an OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`) on every platform:
native OpenCV on Android, OpenCV.js (WebAssembly) on iOS, the web and Electron.

### isScannerAvailable()

```typescript
isScannerAvailable() => any
```

Check whether the native document scanner can be used now: Google ML Kit on Android, VisionKit on iOS.
Always `{ available: false, reason: 'unsupported-platform' }` on the web and Electron.

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### installScanner()

```typescript
installScanner() => any
```

Android: download the Google ML Kit scanner module. Progress is notified by the `scannerInstallProgress` event;
the promise resolves when the install is completed.
iOS: resolves at once (VisionKit is part of the system). Web: rejects (unavailable).

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### scanDocument(...)

```typescript
scanDocument(options?: ScanDocumentOptions | undefined) => any
```

Open the native document scanner: Google ML Kit on Android, VisionKit (`VNDocumentCameraViewController`) on
iOS. Rejects with code `CANCELED` when the user closes it. Web: rejects (unavailable).

On Android, the system may destroy the app while the scanner is open: the promise then never resolves,
and the result is delivered by the `appRestoredResult` event of `@capacitor/app`
(`pluginId === 'DocumentScanner'`, `methodName === 'scanDocument'`).

| Param         | Type                                                                |
| ------------- | ------------------------------------------------------------------- |
| **`options`** | <code><a href="#scandocumentoptions">ScanDocumentOptions</a></code> |

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### detectPage(...)

```typescript
detectPage(options: DetectPageOptions) => any
```

Find the outline of a paper page in a photo (OpenCV fallback).

| Param         | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| **`options`** | <code><a href="#detectpageoptions">DetectPageOptions</a></code> |

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### warpPage(...)

```typescript
warpPage(options: WarpPageOptions) => any
```

Crop and straighten a page (perspective transform) from its 4 corners (OpenCV fallback).

| Param         | Type                                                        |
| ------------- | ----------------------------------------------------------- |
| **`options`** | <code><a href="#warppageoptions">WarpPageOptions</a></code> |

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### enhancePage(...)

```typescript
enhancePage(options: EnhancePageOptions) => any
```

Flatten the lighting (white paper background, ink colors kept), lightly sharpen, and check the page quality.
Never binarizes the image. Used for the pages of both paths (ML Kit and fallback).

| Param         | Type                                                              |
| ------------- | ----------------------------------------------------------------- |
| **`options`** | <code><a href="#enhancepageoptions">EnhancePageOptions</a></code> |

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### addListener('scannerInstallProgress', ...)

```typescript
addListener(eventName: 'scannerInstallProgress', listenerFunc: (event: ScannerInstallProgressEvent) => void) => any
```

Called while the Google ML Kit scanner module is installed (Android only).

| Param              | Type                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| **`eventName`**    | <code>'scannerInstallProgress'</code>                                                                   |
| **`listenerFunc`** | <code>(event: <a href="#scannerinstallprogressevent">ScannerInstallProgressEvent</a>) =&gt; void</code> |

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### removeAllListeners()

```typescript
removeAllListeners() => any
```

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### Interfaces


#### IsScannerAvailableResult

| Prop            | Type                                                                          | Description                                   |
| --------------- | ----------------------------------------------------------------------------- | --------------------------------------------- |
| **`available`** | <code>boolean</code>                                                          | `true` if `scanDocument()` can be called now. |
| **`reason`**    | <code><a href="#scannerunavailablereason">ScannerUnavailableReason</a></code> | Set when `available` is `false`.              |


#### ScanDocumentOptions

| Prop                       | Type                                                | Description                                                                                            | Default             |
| -------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------- |
| **`galleryImportAllowed`** | <code>boolean</code>                                | Allow importing pages from the photo gallery (Android only).                                           | <code>false</code>  |
| **`pageLimit`**            | <code>number</code>                                 | Maximum number of pages. On iOS, VisionKit has no such option: the pages beyond the limit are dropped. | <code>10</code>     |
| **`resultFormats`**        | <code>'JPEG' \| 'PDF' \| 'JPEG_PDF'</code>          |                                                                                                        | <code>'JPEG'</code> |
| **`scannerMode`**          | <code><a href="#scannermode">ScannerMode</a></code> |                                                                                                        | <code>'FULL'</code> |


#### ScanDocumentResult

| Prop        | Type                                             | Description                                                                                                                      |
| ----------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| **`pages`** | <code>{}</code>                                  | `file://` URIs of the scanned pages (JPEG, in the app cache directory), in page order. Set when `resultFormats` includes `JPEG`. |
| **`pdf`**   | <code>{ uri: string; pageCount: number; }</code> | Set when `resultFormats` includes `PDF`.                                                                                         |


#### DetectPageOptions

| Prop      | Type                | Description                                                                                                                                                                                                                  |
| --------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`uri`** | <code>string</code> | The image to analyse. Android: `file://` or `content://` URI, or absolute file path. iOS: `file://` URI (read through `Capacitor.convertFileSrc()`), `capacitor://` or `blob:` URL. Web: `blob:`, `data:` or `http(s):` URL. |


#### DetectPageResult

| Prop            | Type                 | Description                                                                                                                         |
| --------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **`found`**     | <code>boolean</code> | `true` if a page outline was found. When `false`, `corners` are the image corners.                                                  |
| **`corners`**   | <code>{}</code>      | The 4 page corners, in pixels of the source image (after EXIF orientation), ordered top-left, top-right, bottom-right, bottom-left. |
| **`width`**     | <code>number</code>  | Width of the source image (after EXIF orientation), in pixels.                                                                      |
| **`height`**    | <code>number</code>  | Height of the source image (after EXIF orientation), in pixels.                                                                     |
| **`areaRatio`** | <code>number</code>  | Area of the detected page divided by the image area (0 when not found).                                                             |


#### Point

A point, in pixels of the image it refers to (origin: top-left corner, after EXIF orientation).

| Prop    | Type                |
| ------- | ------------------- |
| **`x`** | <code>number</code> |
| **`y`** | <code>number</code> |


#### WarpPageOptions

| Prop              | Type                        | Description                                                                                                                                                    | Default             |
| ----------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **`uri`**         | <code>string</code>         | The source image (same formats as <a href="#detectpageoptions">`DetectPageOptions.uri`</a>).                                                                   |                     |
| **`corners`**     | <code>{}</code>             | The 4 page corners in the source image, ordered top-left, top-right, bottom-right, bottom-left (typically from `detectPage()`, possibly adjusted by the user). |                     |
| **`paperFormat`** | <code>'auto' \| 'A4'</code> | `A4`: force the A4 aspect ratio (√2), portrait or landscape from the measured sides. `auto`: keep the measured aspect ratio.                                   | <code>'auto'</code> |
| **`maxSize`**     | <code>number</code>         | Maximum length of the longest output side, in pixels (never upscaled beyond the measured size).                                                                | <code>3508</code>   |
| **`quality`**     | <code>number</code>         | JPEG quality, from 0 to 100.                                                                                                                                   | <code>92</code>     |


#### ImageResult

An image written by the plugin.

| Prop         | Type                | Description                                                                                                    |
| ------------ | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| **`uri`**    | <code>string</code> | Android: `file://` URI in the app cache directory. Web and iOS: `blob:` URL (revoke it when no longer needed). |
| **`width`**  | <code>number</code> |                                                                                                                |
| **`height`** | <code>number</code> |                                                                                                                |


#### EnhancePageOptions

| Prop                | Type                | Description                                                                                                 | Default           |
| ------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------- |
| **`uri`**           | <code>string</code> | The (already warped) page image (same formats as <a href="#detectpageoptions">`DetectPageOptions.uri`</a>). |                   |
| **`quality`**       | <code>number</code> | JPEG quality, from 0 to 100.                                                                                | <code>92</code>   |
| **`blurThreshold`** | <code>number</code> | Variance of the Laplacian below which the page is considered blurry.                                        | <code>60</code>   |
| **`minLongSide`**   | <code>number</code> | Minimal length of the longest side, in pixels (2400 px ≈ 200 dpi on A4).                                    | <code>2400</code> |


#### EnhancePageResult

| Prop          | Type                                                |
| ------------- | --------------------------------------------------- |
| **`quality`** | <code><a href="#pagequality">PageQuality</a></code> |


#### PageQuality

Quality checks of a page photo. The page should be taken again when `blurry`, `glare` or `tooSmall` is `true`.

| Prop             | Type                 | Description                                                                                               |
| ---------------- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| **`sharpness`**  | <code>number</code>  | Variance of the Laplacian of the page, measured at a fixed size (long side = 1500 px). Higher is sharper. |
| **`blurry`**     | <code>boolean</code> |                                                                                                           |
| **`glareRatio`** | <code>number</code>  | Ratio of saturated pixels (light reflections) in the source image.                                        |
| **`glare`**      | <code>boolean</code> |                                                                                                           |
| **`tooSmall`**   | <code>boolean</code> |                                                                                                           |


#### ScannerInstallProgressEvent

| Prop           | Type                                                                | Description                       |
| -------------- | ------------------------------------------------------------------- | --------------------------------- |
| **`state`**    | <code><a href="#scannerinstallstate">ScannerInstallState</a></code> |                                   |
| **`progress`** | <code>number</code>                                                 | Download progress, from 0 to 100. |


#### PluginListenerHandle

| Prop         | Type                      |
| ------------ | ------------------------- |
| **`remove`** | <code>() =&gt; any</code> |


### Type Aliases


#### ScannerUnavailableReason

Why the native document scanner (Google ML Kit on Android, VisionKit on iOS) cannot be used.

- `unsupported-platform`: web or Electron.
- `play-services-missing` (Android): Google Play services are missing or too old (e.g. Huawei devices).
- `module-not-installed` (Android): the scanner module is not downloaded yet: call `installScanner()`.
- `unsupported-device`: the device cannot run the scanner (Android: less than 1.7 GB of RAM; iOS: VisionKit
  reports the document camera as unsupported). The iOS simulator reports the scanner as available, but it
  has no camera: the scanner opens but cannot capture (scanDocument() may also reject with an AVFoundation
  error after a few seconds).

<code>'unsupported-platform' | 'play-services-missing' | 'module-not-installed' | 'unsupported-device'</code>


#### ScannerMode

Android only (VisionKit on iOS always offers crop and filters).

- `BASE`: crop, rotate, reorder pages.
- `BASE_WITH_FILTER`: `BASE` + image filters (grayscale, auto enhancement).
- `FULL`: `BASE_WITH_FILTER` + ML image cleaning (stains, fingers). Receives Google's future features.

<code>'BASE' | 'BASE_WITH_FILTER' | 'FULL'</code>


### Enums


#### ScannerInstallState

| Members               | Value          |
| --------------------- | -------------- |
| **`UNKNOWN`**         | <code>0</code> |
| **`PENDING`**         | <code>1</code> |
| **`DOWNLOADING`**     | <code>2</code> |
| **`CANCELED`**        | <code>3</code> |
| **`COMPLETED`**       | <code>4</code> |
| **`FAILED`**          | <code>5</code> |
| **`INSTALLING`**      | <code>6</code> |
| **`DOWNLOAD_PAUSED`** | <code>7</code> |

</docgen-api>
