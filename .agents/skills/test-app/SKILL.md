---
name: test-app
description: Run the example test app of the DocumentScanner plugin on the web (Vite), on Android (debug APK on an emulator or a device) or on iOS (Xcode, macOS), to check a change by hand.
---

# Test app (`example-app/`)

One French page: native scanner availability and install, native scan (ML Kit / VisionKit), OpenCV fallback (image → detect → drag the
corners → warp, A4 option → enhance), original vs enhanced view with quality flags and timings, log.

Always: Node 24 first in `PATH` (`export PATH=~/.nvm/versions/node/v24.22.3/bin:$PATH`).

## 1. Build the plugin

```bash
npm install && npm run build      # at the repo root: the app imports the plugin dist/
```

## 2. Web

```bash
cd example-app && npm install && npm start      # Vite dev server, http://localhost:5173
```

Vite copies `wasm/opencv.js` and the fixtures into `example-app/.public` (git-ignored): the "Image de test" list
offers the fixtures; "Choisir une image" opens any file. ML Kit is unavailable on the web (expected).

## 3. Android

```bash
cd example-app && npm run build && npx cap sync android
cd android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64 ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

- APK: `example-app/android/app/build/outputs/apk/debug/app-debug.apk` (~150 MB debug, 4 ABIs).
- Emulator: the ML Kit scanner is never available (`unsupported-device`); test the fallback with the camera
  (virtual scene) or the gallery after `adb push <image> /sdcard/Pictures/` and a media scan. The bundled fixtures
  are web-only (the native plugin reads `file://` and `content://` only).
- Real device with Google Play: "Installer le scanner" then "Scanner" exercises the ML Kit path.
- Debug: `chrome://inspect` (WebView), `adb logcat | grep -iE 'DocumentScanner|OpenCV'`.

## 4. iOS (macOS only)

```bash
cd example-app && npm run build && npx cap add ios   # once (the ios/ platform is not committed yet)
npx cap sync ios && npx cap open ios                  # run on an iPhone from Xcode
```

- Add `NSCameraUsageDescription` to `ios/App/App/Info.plist`.
- VisionKit needs a camera: on the simulator `isScannerAvailable` gives `{ available: true }` and the scanner
  opens, but it has no camera: it cannot capture, and may close by itself after a few seconds (AVFoundation error
  -11800, `scanDocument` rejects). Cancel and `BUSY` can be tested. The fallback works, with a gallery image.
- Debug: Safari → Develop → the device → the WebView.

## 5. Check

- No console error; each step shows its timing; enhanced page has a white background and dark ink.
- Check one OpenCV per ABI in the APK: `unzip -l app-debug.apk | grep libopencv`.
