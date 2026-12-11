---
paths:
  - "ios/**"
  - "Package.swift"
  - "*.podspec"
  - "scripts/ios/**"
---

## iOS rules

See [docs/ios.md](../../docs/ios.md).

- Only the native scanner is Swift (`isScannerAvailable`, `installScanner`, `scanDocument`, VisionKit); the OpenCV
  methods are the web implementation in WKWebView. Do not list them in `pluginMethods`: Capacitor would then send
  them to Swift instead of the JS implementation registered for `ios` in `src/index.ts`.
- Keep the same contract as Android: `file://` page URIs, reject code `CANCELED` on cancel, `unsupported-device`
  when the scanner cannot run.
- Both CocoaPods (`EIsCapacitorDocumentScanner.podspec`) and SPM (`Package.swift`, `capacitor-swift-pm` of
  the Capacitor major) must build; keep the iOS deployment target of the Capacitor major (15 for Capacitor 8).
- Settle the pending call once, on the main thread (`finishScan`); write files off the main thread.
- No Xcode on Linux: run `npm run typecheck:ios` (Swift container, stubs in `scripts/ios/stubs/`, warnings are
  errors) after every Swift change, and add to the stubs any new Apple/Capacitor API the code uses (same signature
  as the SDK). It does not replace `npm run verify:ios` on macOS nor a test on an iPhone (VisionKit needs a camera:
  on the simulator the scanner opens, but cannot capture and may fail with an AVFoundation error).
