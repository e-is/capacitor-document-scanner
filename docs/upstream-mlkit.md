# Upstream: Capawesome `@capacitor-mlkit/document-scanner`

The Google ML Kit part of this plugin (Android) is **derived** from
[`@capacitor-mlkit/document-scanner`](https://github.com/capawesome-team/capacitor-mlkit/tree/main/packages/document-scanner)
by Robin Genz and the Capawesome contributors, licensed under Apache-2.0 (see [`NOTICE`](../NOTICE)).
It is neither a dependency nor a fork: the code was copied, renamed and adapted, so that one local plugin offers
both the ML Kit scanner and the OpenCV fallback. Upstream changes are brought in with the
[`upstream-mlkit-sync`](../.agents/skills/upstream-mlkit-sync/SKILL.md) skill.

## Current base

**8.2.2** (tag `@capacitor-mlkit/document-scanner@8.2.2`, 2026-10-31), Capacitor 8.

## API mapping

| Upstream | This plugin |
|----------|-------------|
| `scanDocument(options)` → `{ scannedImages, pdf }` | `scanDocument(options)` → `{ pages, pdf }` |
| option `resultFormats` default `'JPEG_PDF'` | default `'JPEG'` |
| `isGoogleDocumentScannerModuleAvailable()` → `{ available }` | `isScannerAvailable()` → `{ available, reason }` (also checks Play services, RAM, emulator) |
| `installGoogleDocumentScannerModule()` (resolves when the install starts) | `installScanner()` |
| event `googleDocumentScannerModuleInstallProgress` | event `scannerInstallProgress` |
| `GoogleDocumentScannerModuleInstallState` | `ScannerInstallState` (same values) |
| Web: every method rejects | Web: `isScannerAvailable` → `unsupported-platform`; OpenCV fallback available |

## File mapping

See [docs/android.md](android.md) for the current Java classes. Upstream files
(`packages/document-scanner/android/src/main/java/io/capawesome/capacitorjs/plugins/mlkit/documentscanner/`):

| Upstream file | Here (`android/src/main/java/net/sumaris/capacitor/documentscanner/`) |
|---------------|------|
| `DocumentScannerPlugin.java` | `DocumentScannerPlugin.java` (bridge; also exposes the OpenCV methods) |
| `DocumentScanner.java` | `MlKitScanner.java` (the `*ResultCallback` interfaces are nested in it) |
| `ModuleInstallProgressListener.java` | `ModuleInstallProgressListener.java` |
| `IsGoogleDocumentScannerModuleAvailableResultCallback.java`, `InstallDocumentScannerModuleResultCallback.java` | nested interfaces of `MlKitScanner` |
| — | `DeviceRequirements.java` (ours: RAM and emulator checks of `isScannerAvailable`) |

Behaviour differences: `installScanner()` resolves when the install is **completed** (upstream: when it starts) and
rejects on FAILED/CANCELED; closing the scanner rejects with code `CANCELED`.

## Sync history

| Date | Upstream | Ported | Ignored |
|------|----------|--------|---------|
| 2026-12-11 | 8.2.2 (initial copy) | everything Android, incl. the `appRestoredResult` fix (#366) | iOS (no ML Kit document scanner on iOS upstream either) |
