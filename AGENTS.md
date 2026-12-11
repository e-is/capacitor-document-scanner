# AI agents guide — @sumaris-net/capacitor-document-scanner

Capacitor plugin to scan paper documents, on Android, iOS, the web and Electron:

- **native document scanner** when available: Google ML Kit on Android (code derived from Capawesome
  `@capacitor-mlkit/document-scanner`, see [docs/upstream-mlkit.md](docs/upstream-mlkit.md)), VisionKit on iOS
  (Swift, [docs/ios.md](docs/ios.md));
- **OpenCV fallback** (`detectPage`, `warpPage`, `enhancePage`): native OpenCV on Android, OpenCV.js (WebAssembly)
  on iOS (the web implementation is registered for `ios` too), the web and Electron.

Main consumer: the SUMARiS app (`sumaris-app`, Angular 21 + Ionic 8 + Capacitor 8), which also uses native OpenCV
in its ObsFish plugin: both must use **the same OpenCV version** (`opencvVersion` in the app `variables.gradle`).

## General

- Ask the user when an instruction is unclear or not feasible.
- Code, comments, logs, commits and docs in **English**. The test app UI (`example-app/`) is in **French** (end users).
- The API contract is [`src/definitions.ts`](src/definitions.ts); the OpenCV algorithms are specified in
  [`docs/algorithm.md`](docs/algorithm.md). Both implementations (Android, web) follow them.
- Node: `export PATH=~/.nvm/versions/node/v24.22.3/bin:$PATH`. JDK 21 for Gradle
  (`JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64`).
- Commits: no `Co-Authored-By` line.

## Rules

Loaded on demand (see `paths:` in each file); `common.md` is always loaded.

| File | Loaded for | Description |
|------|------------|-------------|
| [common.md](.agents/rules/common.md) | always | Repository layout, versions, conventions, definition of done |
| [algorithm-parity.md](.agents/rules/algorithm-parity.md) | `docs/algorithm.md`, OpenCV code (Java and web), `test/fixtures/**` | The Android and web fallbacks must stay equivalent |
| [android.md](.agents/rules/android.md) | `android/**`, `example-app/android/**` | Java plugin, ML Kit, OpenCV native, Gradle, emulator tests |
| [ios.md](.agents/rules/ios.md) | `ios/**`, `Package.swift`, `*.podspec`, `scripts/ios/**` | Swift VisionKit scanner, CocoaPods/SPM, Linux type-check |
| [web.md](.agents/rules/web.md) | `src/**`, `scripts/opencv-js/**`, `example-app/src/**` | Web implementation, OpenCV.js build, worker, tests |

## Skills

| Skill | Description |
|-------|-------------|
| [branching](.agents/skills/branching/SKILL.md) | Branch and version naming, aligned on the Capacitor major version |
| [capacitor-upgrade](.agents/skills/capacitor-upgrade/SKILL.md) | Move the plugin to a new Capacitor major version (and keep a maintenance branch) |
| [upstream-mlkit-sync](.agents/skills/upstream-mlkit-sync/SKILL.md) | Bring the features and fixes of Capawesome `@capacitor-mlkit/document-scanner` into this plugin |
| [opencv-upgrade](.agents/skills/opencv-upgrade/SKILL.md) | Change the OpenCV version (native + OpenCV.js rebuild), in step with the SUMARiS app |
| [release](.agents/skills/release/SKILL.md) | Version, changelog, tag and npm publication |
| [test-app](.agents/skills/test-app/SKILL.md) | Run the test app (web, Android, iOS), build the test APK |
