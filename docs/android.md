# Android implementation

Java library in `android/` (package `net.sumaris.capacitor.documentscanner`), Capacitor 8, AGP 8.13, JDK 21.
Two independent parts behind one Capacitor plugin:

- the **Google ML Kit document scanner** (`isScannerAvailable`, `installScanner`, `scanDocument`), derived from
  Capawesome `@capacitor-mlkit/document-scanner` 8.2.2 (Apache-2.0, see [upstream-mlkit.md](upstream-mlkit.md));
- the **OpenCV fallback** (`detectPage`, `warpPage`, `enhancePage`), native OpenCV, following
  [algorithm.md](algorithm.md) step by step.

## Classes

| Class | Role | Derived from Capawesome |
|-------|------|-------------------------|
| `DocumentScannerPlugin` | Capacitor bridge (`@CapacitorPlugin(name = "DocumentScanner")`): option parsing, results, event `scannerInstallProgress`, single-thread executor for the OpenCV methods | `DocumentScannerPlugin.java` |
| `MlKitScanner` | ML Kit: availability checks, module install (resolves on `STATE_COMPLETED`), scan intent | `DocumentScanner.java` (+ the `*ResultCallback` interfaces, now nested) |
| `ModuleInstallProgressListener` | `InstallStatusListener` → progress (0–100) | `ModuleInstallProgressListener.java` |
| `DeviceRequirements` | Pure functions: RAM threshold (JVM unit tested) | — |
| `ImageLoader` | OpenCV init (`OpenCVLoader.initLocal()`, once), decode (`file://`, `content://`, absolute path), EXIF orientation (`ExifInterface`), JPEG output to `getCacheDir()/document-scanner/` (returns `file://` URIs) | — |
| `PageDetector` | `detectPage` (algorithm.md §1) | — |
| `PageWarper` | `warpPage` (algorithm.md §2) | — |
| `PageEnhancer` | `enhancePage`: quality checks + enhancement (algorithm.md §3) | — |
| `PageGeometry` | Pure geometry and statistics (corner ordering, warp size with A4 snapping and `maxSize`, histogram percentile, Canny thresholds...): no Android/OpenCV dependency, JVM unit tested | — |

The constants keep the names of algorithm.md (`DETECT_LONG_SIDE`, `BG_KERNEL_RATIO`, `GLARE_LEVEL`...) so that
they can be grepped on both platforms.

### Threads and memory

- ML Kit calls run on the main thread (Play services `Task` listeners); the scan goes through Capacitor
  `startActivityForResult` with `ActivityResultContracts.StartIntentSenderForResult().createIntent(...)` and an
  `@ActivityCallback`, so that a scan result is still delivered by the `appRestoredResult` event of `@capacitor/app`
  when Android destroyed the app while the scanner was open.
- OpenCV methods run on a single-thread executor (one image in memory at a time); every `Mat` is released in
  `finally` blocks. Images cross the bridge as URIs only.

### Implementation choices (not fixed by algorithm.md)

- The **percentile**, **image corners**, clamping and the weak-candidate area follow the "Common definitions" of
  algorithm.md (`PageGeometry.percentile`, `imageCorners`, `unscaleAndClamp`).
- **Candidate selection** (algorithm.md §1 step 5): drop candidates ≥ `MAX_AREA_RATIO` × image area, drop those
  cut by the image border (`PageGeometry.touchesBorder`, `BORDER_MARGIN` × long side of the 1000 px detection
  image), then the largest 4-vertex candidate, else the largest weak (`minAreaRect`) one.
- Decoding uses `Imgcodecs.imdecode(IMREAD_COLOR | IMREAD_IGNORE_ORIENTATION)` then applies the EXIF orientation
  read by `ExifInterface` (all 8 values, flips included), so OpenCV does not rotate twice.
- `enhancePage` writes the result with the same size as the input; `quality` is measured on the input.

## `isScannerAvailable`: how it decides

Checks in this order; the first failing one gives the `reason`:

1. `GoogleApiAvailability.isGooglePlayServicesAvailable() != SUCCESS` → `play-services-missing`
   (no or outdated Play services, e.g. Huawei devices).
2. Total RAM (`ActivityManager.MemoryInfo.totalMem`) < 1.7 GB → `unsupported-device` (decimal: 1 700 000 000
   bytes, so that "2 GB" devices reporting ~1.8 GB pass).
3. `ModuleInstallClient.areModulesAvailable(scanner) == false` → `module-not-installed` (call `installScanner()`).

Otherwise `{ available: true }`. `installScanner()` emits `scannerInstallProgress` `{ state, progress }` and resolves
when the module is installed (immediately if it already was); it rejects on `FAILED` / `CANCELED`.
`scanDocument()` rejects with code `CANCELED` when the user closes the scanner.

## Dependencies (`android/build.gradle`)

Every version can be overridden by the app's `variables.gradle` (`rootProject.ext`):

| Variable | Default | Library |
|----------|---------|---------|
| `mlkitDocumentScannerVersion` | 16.0.0 | `com.google.android.gms:play-services-mlkit-document-scanner` |
| `playServicesBaseVersion` | 18.5.0 | `com.google.android.gms:play-services-base` (`GoogleApiAvailability`, `ModuleInstall`; already transitive) |
| `opencvVersion` | 4.12.0 | `org.opencv:opencv` (Maven Central AAR, all ABIs) |
| `androidxExifInterfaceVersion` | 1.4.1 | `androidx.exifinterface:exifinterface` |

**OpenCV**: the app must define `opencvVersion` in its `variables.gradle` so that all its plugins (e.g. the SUMARiS
ObsFish plugin) resolve the **same** `org.opencv:opencv` artifact: the APK then contains a single
`libopencv_java4.so` per ABI (check with `unzip -l app-debug.apk | grep opencv`). Two different OpenCV artifacts
would give duplicate `.so` files (build error, or `pickFirst` hiding a version mismatch).

**OpenCV.js**: an app that copies `opencv.js` into its web assets should leave it out of the APK with
`ignoreAssetsPattern` (`...:!<dir>document-scanner`, see the README): Android never loads it. Check with
`unzip -l app-debug.apk | grep opencv.js` (nothing). After a change of the pattern, an incremental build keeps the
same APK size (the removed entry leaves a gap): compare sizes on a clean build.

## Tests

JDK 21 is required (`export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64`); the default JDK 25 is not supported by
AGP 8.13. `android/local.properties` (`sdk.dir=...`) or `ANDROID_HOME` must point to the Android SDK.

```bash
npm install                      # the library build needs node_modules/@capacitor/android
npm run verify:android           # = cd android && ./gradlew clean build test (JVM unit tests)
```

- **JVM unit tests** (`android/src/test`): `PageGeometryTest`, `DeviceRequirementsTest`. Reports in
  `android/build/test-results/testDebugUnitTest/`.
- **Instrumented tests** (`android/src/androidTest`), on an emulator or a device:

  ```bash
  cd android
  export ANDROID_SERIAL=emulator-5554   # when several devices are connected
  ./gradlew connectedAndroidTest
  ```

  - `PageAlgorithmsTest`: self-contained, draws synthetic photos with OpenCV (off-white page with ruled lines,
    text and a blue line, perspective, dark textured background, lighting gradient) and checks `detectPage`
    (corners within 1 % of the diagonal, also on a 12 Mpx image), `warpPage` (size, A4, `maxSize`),
    `enhancePage` (paper ≥ 235, ink < 120, blue ink kept, `blurry`/`glare`/`tooSmall`), EXIF orientations 1 to 8,
    `file://` / absolute path input and the cache output.
  - `FixturesParityTest`: runs every entry of the shared `test/fixtures/ground-truth.json` (packaged as androidTest
    assets through `sourceSets.androidTest.assets.srcDirs += ['../test/fixtures']`) with the tolerances of
    algorithm.md "Parity checks" (corners, expected `warp` size and `paperFormat`, only the `flags` present, paper
    bands and 1 % ink percentile on the synthetic pages). Skipped when the file is absent. Detected corners are
    logged as `CORNERS <file> <found> [[x,y]...]` to compare with the web implementation.
    Per-image results are logged: `adb logcat -s FixturesParityTest PageAlgorithmsTest`.
  - Reports: `android/build/reports/androidTests/connected/debug/index.html`.

### Emulator notes

- Any x86_64 system image works for the OpenCV tests (the OpenCV AAR ships x86, x86_64, armeabi-v7a, arm64-v8a).
  Headless: `emulator -avd <name> -no-window -no-audio -no-boot-anim`, then wait for
  `adb shell getprop sys.boot_completed` = 1.
- The ML Kit scanner **works on Google Play system images** (`Medium_Tablet_Android_16`, API 36: install, camera
  virtual scene, gallery import). Emulators without Play services report `play-services-missing`. Still test cancel, multi-page and `appRestoredResult` (Developer options → "Don't keep activities") on
  a real device with Google Play services.
- `enhancePage` on a page already cleaned by ML Kit reports `glare: true` (the paper is pure white: the glare
  heuristic counts it).
- The plugin methods can be called on the test app from a shell through the WebView DevTools protocol (debug
  builds): `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`, then `Runtime.evaluate` of
  `Capacitor.Plugins.DocumentScanner.detectPage({ uri })` (or use `chrome://inspect`).

## Test app

`example-app/android` is a Capacitor 8 platform (`npx cap add android`), appId
`net.sumaris.capacitor.documentscanner.example`, with `opencvVersion` in its `variables.gradle`:

```bash
npm run build                    # the plugin dist/ (the example app imports it)
cd example-app && npm install && npm run build && npx cap sync android
cd android && ./gradlew assembleDebug   # app/build/outputs/apk/debug/app-debug.apk
```
