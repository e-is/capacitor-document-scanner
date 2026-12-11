# Contributing

Issues and pull requests: <https://github.com/e-is/capacitor-document-scanner>. Agents (and humans) also read
[AGENTS.md](AGENTS.md) and its rules and skills in [`.agents/`](.agents).

## Setup

Node 24, JDK 21 and the Android SDK (Android), Xcode (iOS, macOS only), podman or docker (OpenCV.js build, Swift
type-check on Linux).

```shell
npm install
```

## Scripts

| Script | What it does |
|--------|--------------|
| `npm run build` | docgen (README API section), `tsc`, worker bundle, rollup (`dist/`) |
| `npm run lint` / `npm run fmt` | ESLint + Prettier (TypeScript, Java) |
| `npm test` | vitest on Node: the OpenCV.js algorithms on all the shared fixtures (`test/fixtures/`) |
| `npm run test:browser` | Playwright: the web implementation in a browser, worker and main thread. `BROWSER=webkit` (Safari engine, iOS), `CSP="<policy>"` (Content Security Policy check) |
| `npm run verify:android` | `./gradlew clean build test` (JVM tests); instrumented tests: `cd android && ./gradlew connectedAndroidTest` on an emulator |
| `npm run typecheck:ios` | Swift type-check on Linux (Swift container, stubs of the Apple frameworks) |
| `npm run verify:ios` | `xcodebuild` of the Swift package (macOS) |
| `npm run fixtures:synthetic` | regenerate the synthetic test images |
| `npm run release` | `scripts/release.sh <x.y.z>`: see the `release` skill |

## Branches and versions

The plugin major version is the Capacitor major version. `main` is the newest Capacitor major; `v<N>.x` keep the
older ones; fixes go into the oldest branch that needs them, then are merged forward. Tags are the bare version
(`8.1.0`). See [`.agents/skills/branching`](.agents/skills/branching/SKILL.md).

## Before a pull request

- The definition of done of [`.agents/rules/common.md`](.agents/rules/common.md).
- The repository is **public**: no personal data in images (faces, names, identifiers, GPS EXIF), even from a
  public document; no real field forms; no secrets (they go in the git-ignored `.local/env.sh`).
