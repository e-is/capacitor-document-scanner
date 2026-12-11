---
name: upstream-mlkit-sync
description: "Bring the features and fixes of Capawesome @capacitor-mlkit/document-scanner (the code our ML Kit path derives from) into this plugin: find the new upstream versions, read their changelog, diff the Android sources between tags, port the relevant changes. Use periodically, before a release, or when an ML Kit scanner bug is reported."
---

# Sync with upstream Capawesome `@capacitor-mlkit/document-scanner`

Our ML Kit code (Android) is **derived** from Capawesome (Apache-2.0), not a dependency and not a fork.
The upstream version it is based on is written in [`docs/upstream-mlkit.md`](../../../docs/upstream-mlkit.md)
("Current base"), with the mapping between their files and ours. Upstream:

- repository: `https://github.com/capawesome-team/capacitor-mlkit` (monorepo), package `packages/document-scanner/`;
- tags: `@capacitor-mlkit/document-scanner@<version>` (e.g. `@capacitor-mlkit/document-scanner@8.2.2`);
- changelog: `packages/document-scanner/CHANGELOG.md` (changesets format, one line per commit with PR link);
- breaking changes: `packages/document-scanner/BREAKING.md`;
- npm: `@capacitor-mlkit/document-scanner` (`npm view @capacitor-mlkit/document-scanner versions time`).

## Procedure

Branch `upstream/mlkit-<new version>` from `main` (or from `capacitor-<N>` for a maintenance line: pick the
newest upstream version **of the same Capacitor major**).

1. **What is new**: base version `B` from docs/upstream-mlkit.md; list newer versions:
   `npm view @capacitor-mlkit/document-scanner versions --json` and
   `git ls-remote --tags https://github.com/capawesome-team/capacitor-mlkit.git | grep document-scanner`.
2. **Read the changelog** between `B` and the target `T`:
   `curl -s https://raw.githubusercontent.com/capawesome-team/capacitor-mlkit/main/packages/document-scanner/CHANGELOG.md`
   Classify each entry: Android fix / feature → port; iOS-only or docs-only → ignore (we have no iOS ML Kit
   code); dependency bumps → apply the version to our defaults if compatible.
3. **Diff the sources** between the two tags (only the package):
   ```bash
   git clone --filter=blob:none --no-checkout https://github.com/capawesome-team/capacitor-mlkit.git /tmp/capacitor-mlkit
   cd /tmp/capacitor-mlkit
   git diff "@capacitor-mlkit/document-scanner@B" "@capacitor-mlkit/document-scanner@T" -- \
     packages/document-scanner/android packages/document-scanner/src/definitions.ts
   ```
   (Alternative without git: `npm pack @capacitor-mlkit/document-scanner@B` and `@T` in two scratch dirs and
   `diff -ru` their `android/` and `dist/esm/definitions.d.ts`.)
   Also look at individual commits linked from the changelog for the reasoning.
4. **Port** each relevant hunk using the file mapping of docs/upstream-mlkit.md. Their option/field names differ
   from ours (`scannedImages` → `pages`, `googleDocumentScannerModuleInstallProgress` →
   `scannerInstallProgress`, `isGoogleDocumentScannerModuleAvailable` → `isScannerAvailable`...): keep **our**
   API; a new upstream option becomes a new optional option in `src/definitions.ts` (JSDoc + `@since`), with a
   web behaviour defined (usually ignored or `unavailable`).
5. **Dependencies**: if upstream bumps `play-services-mlkit-document-scanner` (their `mlkitDocumentScannerVersion`),
   bump our default in `android/build.gradle` (check Google's release notes:
   `https://developers.google.com/ml-kit/release-notes`).
6. Keep the Apache-2.0 header of the derived files; update "Current base" to `T` and the "Sync history" table in
   docs/upstream-mlkit.md (date, versions, what was ported / ignored and why).
7. Test: `./gradlew clean build test`; the ML Kit path **only works on a real device with Google Play services**
   (not on emulators): test `scanDocument`, cancel, multi-page, `installScanner` (clear Play services data or use a
   device without the module) and the `appRestoredResult` path (Developer options → "Don't keep activities").
8. `CHANGELOG.md` entry "ML Kit: synced with Capawesome <T> (…)". Merge request, then `release`.
