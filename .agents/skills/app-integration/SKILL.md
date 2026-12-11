---
name: app-integration
description: "Integrate the plugin in a Capacitor app (the SUMARiS app is the reference), or test a local change of the plugin in that app: dependency, Android (opencvVersion, OpenCV.js left out of the APK), iOS (pod, Info.plist), web/Electron (OpenCV.js asset, CSP), capacitor.config includePlugins. Use when wiring the plugin into an app or when an app does not see a plugin change."
---

# Integrate the plugin in an app

Reference: `sumaris-app`, branch `feature/document-scanner` (`src/app/photo/document-scan/`, rule
`.agents/rules/document-scanner.md` of the app).

## Checklist

| Where | What |
|-------|------|
| `package.json` | `@e-is/capacitor-document-scanner` (`^8.x` from npm, `@cap8`; or `file:../../divers/capacitor-document-scanner` (path of the plugin checkout, relative to the app) for a local plugin) |
| `capacitor.config.ts` | when the app uses `includePlugins`: list the plugin for **android and ios**, else `cap sync` silently skips it |
| `android/variables.gradle` | `opencvVersion = '4.12.0'` (same as the plugin and every other OpenCV user of the app: one `libopencv_java4.so` per ABI) |
| `android/app/build.gradle` | `aaptOptions.ignoreAssetsPattern` + `:!<dir>document-scanner`: OpenCV.js is web-only (README) |
| `ios/App/Podfile` | `pod 'EIsCapacitorDocumentScanner'` (written by `npx cap sync ios`; `pod install` on macOS only) |
| `ios/App/App/Info.plist` | `NSCameraUsageDescription` |
| web assets (`angular.json`) | copy `wasm/opencv.js` to `assets/document-scanner/` (web, iOS, Electron use it) |
| Electron CSP | `connect-src … blob:` and `worker-src … blob:` (check with the plugin's `CSP=… npm run test:browser`) |

App code: choose the path with `isScannerAvailable()` (`native` on Android/iOS, else the OpenCV fallback), enhance
every page with `enhancePage()`, ignore its `glare` flag for native scanner pages (they are already white), revoke
the `blob:` URLs it returns, delete the `file://` cache files when done, and listen to `appRestoredResult`
(`@capacitor/app`, Android) for scans delivered after the app was restarted.

## Test a local plugin change in the app

1. In the plugin: `npm run build` (the app imports `dist/`).
2. In the app, refresh its copy: with `install-links=true` (`.npmrc`, so the plugin resolves the app's
   `@capacitor/core`) `node_modules` holds a **copy**, not a link: reinstall the dependency, or copy `package.json`,
   `dist/`, `ios/`, `Package.swift` and the podspec into `node_modules/@e-is/capacitor-document-scanner/`.
   In a git worktree, `npm install` of a `file:` dependency may rewrite its relative path in `package*.json`: revert.
3. `npx cap sync android|ios`, then build (Android: `./gradlew assembleDebug`, JDK 21).
4. Check: `unzip -l app-debug.apk | grep -E 'libopencv|opencv.js'` → one `.so` per ABI, no `opencv.js`.
