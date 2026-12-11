# @sumaris-net/capacitor-document-scanner

Capacitor plugin to scan paper documents: Google ML Kit document scanner, with an OpenCV fallback (native Android and WebAssembly)

## Install

To use npm

```bash
npm install @sumaris-net/capacitor-document-scanner
````

To use yarn

```bash
yarn add @sumaris-net/capacitor-document-scanner
```

Sync native files

```bash
npx cap sync
```

## Web, iOS and Electron

The OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`) runs with a reduced OpenCV.js build shipped in
`wasm/opencv.js`. Copy it into your app assets, at `assets/document-scanner/opencv.js` by default. For Angular
(`angular.json`, build `assets`):

```json
{ "glob": "opencv.js", "input": "node_modules/@sumaris-net/capacitor-document-scanner/wasm", "output": "assets/document-scanner" }
```

Another URL can be set with `configureDocumentScannerWeb({ opencvUrl })`. See [docs/web.md](docs/web.md) (worker,
Vite, Content Security Policy, known limits). The ML Kit scanner is Android-only.

**Android apps**: the web assets are copied into the APK, but Android uses the native OpenCV. Leave OpenCV.js out of
the APK (2.5 MB) by adding its folder to the asset ignore pattern of `android/app/build.gradle`:

```groovy
android {
    aaptOptions {
        // Capacitor's default pattern + the web-only OpenCV.js folder
        ignoreAssetsPattern = '!.svn:!.git:!.ds_store:!*.scc:.*:!CVS:!thumbs.db:!picasa.ini:!*~:!<dir>document-scanner'
    }
}
```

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

Scan paper documents: the Google ML Kit document scanner when available (Android with Google Play services),
and an OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`) on Android (native) and on the web (WebAssembly).

### isScannerAvailable()

```typescript
isScannerAvailable() => any
```

Check whether the Google ML Kit document scanner can be used now.
Always `{ available: false, reason: 'unsupported-platform' }` on the web.

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### installScanner()

```typescript
installScanner() => any
```

Start downloading the Google ML Kit scanner module (Android only).
Progress is notified by the `scannerInstallProgress` event; the promise resolves when the install is completed.

**Returns:** <code>any</code>

**Since:** 8.0.0

--------------------


### scanDocument(...)

```typescript
scanDocument(options?: ScanDocumentOptions | undefined) => any
```

Open the Google ML Kit document scanner (Android only).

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

| Prop                       | Type                                                | Description                                   | Default             |
| -------------------------- | --------------------------------------------------- | --------------------------------------------- | ------------------- |
| **`galleryImportAllowed`** | <code>boolean</code>                                | Allow importing pages from the photo gallery. | <code>false</code>  |
| **`pageLimit`**            | <code>number</code>                                 | Maximum number of pages.                      | <code>10</code>     |
| **`resultFormats`**        | <code>'JPEG' \| 'PDF' \| 'JPEG_PDF'</code>          |                                               | <code>'JPEG'</code> |
| **`scannerMode`**          | <code><a href="#scannermode">ScannerMode</a></code> |                                               | <code>'FULL'</code> |


#### ScanDocumentResult

| Prop        | Type                                             | Description                                                                                |
| ----------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **`pages`** | <code>{}</code>                                  | URIs of the scanned pages (JPEG), in page order. Set when `resultFormats` includes `JPEG`. |
| **`pdf`**   | <code>{ uri: string; pageCount: number; }</code> | Set when `resultFormats` includes `PDF`.                                                   |


#### DetectPageOptions

| Prop      | Type                | Description                                                                                                                                                                                                                           |
| --------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`uri`** | <code>string</code> | The image to analyse. Android: `file://` or `content://` URI, or absolute file path. iOS: `file://` URI or absolute file path (served through `Capacitor.convertFileSrc()`), or any web URL. Web: `blob:`, `data:` or `http(s):` URL. |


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

Why the Google ML Kit document scanner cannot be used.

- `unsupported-platform`: not Android (web, Electron, iOS).
- `play-services-missing`: Google Play services are missing or too old (e.g. Huawei devices).
- `module-not-installed`: the scanner module is not downloaded yet: call `installScanner()`.
- `unsupported-device`: the device cannot run the scanner (less than 1.7 GB of RAM).

<code>'unsupported-platform' | 'play-services-missing' | 'module-not-installed' | 'unsupported-device'</code>


#### ScannerMode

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
