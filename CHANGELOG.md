# Changelog

## Unreleased

### Features

- First version, for Capacitor 8:
  - Google ML Kit document scanner on Android (`isScannerAvailable`, `installScanner`, `scanDocument`), derived from
    Capawesome `@capacitor-mlkit/document-scanner` 8.2.2;
  - OpenCV fallback (`detectPage`, `warpPage`, `enhancePage`): native OpenCV 4.12.0 on Android, reduced OpenCV.js
    on the web (also used on iOS and Electron).
