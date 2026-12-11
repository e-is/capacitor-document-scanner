---
paths:
  - "android/**"
  - "example-app/android/**"
---

## Android rules

See [docs/android.md](../../docs/android.md) for the classes. Package `net.sumaris.capacitor.documentscanner`.

### Build and tests

- Gradle needs **JDK 21**: `export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64` (the default JDK 25 is not
  supported by AGP 8.13). Also `ANDROID_HOME=~/Android/Sdk` (or `android/local.properties`) and a root
  `npm install` (the library resolves `:capacitor-android` from `node_modules/@capacitor/android`).
- Node 24 first in `PATH` (`~/.nvm/versions/node/v24.22.3/bin`): the system npm is very old and rewrites
  `package-lock.json` to lockfileVersion 1.
- `cd android && ./gradlew clean build test` (JVM tests: `PageGeometryTest`, `DeviceRequirementsTest`).
- Instrumented tests (`PageAlgorithmsTest`, `FixturesParityTest`): start an emulator, then
  `ANDROID_SERIAL=emulator-XXXX ./gradlew connectedAndroidTest`. The androidTest assets are `../test/fixtures`;
  read them with `InstrumentationRegistry.getInstrumentation().getContext().getAssets()` (the target context
  does not see them).

### Code

- Keep pure logic (corner ordering, warp size, percentiles, Canny thresholds, device checks) in classes without
  Android dependency (`PageGeometry`, `DeviceRequirements`): they are JVM-testable.
- OpenCV: `OpenCVLoader.initLocal()` once; run OpenCV work on the plugin executor, never on the main thread;
  `release()` every `Mat` in `finally`.
- Decode with `Imgcodecs.IMREAD_IGNORE_ORIENTATION` then apply `ExifInterface` orientation: OpenCV 4.12 would
  otherwise apply the EXIF orientation itself, and it would be applied twice.
- Constants named as in `docs/algorithm.md` (parity with the web code, see `algorithm-parity`).
- ML Kit code derives from Capawesome: keep the Apache header; keep the
  `StartIntentSenderForResult().createIntent()` + `startActivityForResult` + `@ActivityCallback` launch, which makes
  `appRestoredResult` work when Android destroys the app during the scan.

### Emulator and devices

- The ML Kit document scanner **never works on emulators** (`isScannerAvailable` → `unsupported-device`; Play
  images have `sdk_gphone` fingerprints and `ranchu` hardware): test it on a real device with Google Play.
- The OpenCV fallback works on emulators.
- Debug builds: call the plugin from a shell through the WebView DevTools socket
  (`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` + CDP `Runtime.evaluate`).
- Laplacian variance is low on small or sparse synthetic pages: use large, textured synthetic images in tests to
  avoid flaky `blurry` flags.

### Test app (example-app/android)

- `opencvVersion` is set in `example-app/android/variables.gradle` so every plugin shares one OpenCV artifact;
  check with `unzip -l app-debug.apk | grep opencv` (one `libopencv_java4.so` per ABI).
- No `CAMERA` permission: `@capacitor/camera` 8 does not need it, and declaring it without requesting it breaks the
  capture intent.
- Build order: root `npm run build` (the app imports the plugin `dist/`), then the app build, `npx cap sync android`.
